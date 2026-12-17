"""Bloomberg Desktop API worker for the HUD Desk Markets module (bridge/markets-bloomberg.mjs, docs/markets.md).

The bridge starts this script with `python -I -u markets-bloomberg.py <host> <port> <connect_ms>` and talks to it in
JSON lines: one request per line on stdin, one answer per line on stdout. The first line out says whether blpapi
loaded. The worker keeps one blpapi session to the Terminal's bbcomm (localhost:8194 by default) between requests,
so a glasses refresh costs one reference-data round trip, not a new session.

Requests (the bridge validates them first; this script checks them again):
  {"id": 1, "op": "bdp", "securities": ["IBM US Equity"], "fields": ["PX_LAST"], "overrides": {"K": "V"}}
  {"id": 2, "op": "fieldinfo", "fields": ["PX_LAST"]}      -> FLDS metadata (mnemonic, datatype, description)
  {"id": 3, "op": "ping"}                                  -> starts the session, answers {"session": "ready"}
  {"id": 4, "op": "bds", "securities": [...], "fields": [...], "overrides": {...}} -> named bulk rows
  {"id": 5, "op": "bdh", "securities": [...], "fields": [...], "start": "YYYYMMDD", "end": "YYYYMMDD",
   "period": "YEARLY" | "QUARTERLY" | "WEEKLY" | "MONTHLY" | "DAILY", "adjustment"?: "FISCAL" | "ACTUAL", "currency"?: "USD", "overrides"?: {...}} -> dated rows
  {"id": 6, "op": "intraday", "security": "IBM US Equity", "interval": 5,
   "start": "YYYY-MM-DDTHH:MM:SSZ", "end": "YYYY-MM-DDTHH:MM:SSZ"}
   -> one IntradayBarRequest (then BID / BEST_BID if TRADE has no bars). Bars are
   {time ISO UTC, open, high, low, close, volume}; eventType is the type that answered.
  {"id": 7, "op": "lookup", "query": "Alphabet"}
   -> {"results": [{symbol, name, type?, group?, company?, primary?, composite?, currency?, base?}]}: up to 100
   instrument-search rows of every asset class (no yellow-key filter), described by BDPs of LOOKUP_FIELDS, plus up to
   10 primary listings the search missed.
Answers:
  {"id": 1, "ok": true, "data": {...}, "utc": true}
  {"id": 1, "ok": false, "error": "<code>", "message": "<short reason>"}
Error codes: terminal-offline (no session: the Terminal is not running), not-logged-in (the session starts but the
reference-data service does not open), not-entitled, timeout, bad-request, failed.

Reads only: reference data, intraday bars and field metadata. No subscriptions, no order or trading services.
Values: numbers as numbers (NaN as null), dates as 'YYYY-MM-DD', times as 'HH:MM:SS', date-times as ISO 8601.
`utc` says whether the request asked Bloomberg for UTC times (ReferenceDataRequest.useUTCTime).
"""

from __future__ import annotations

import datetime as dt
import json
import math
import os
import re
import sys
import time
from typing import Any

FIELD_RE = re.compile(r"^[A-Z0-9_]{1,40}$")
# A security string as the bridge sends it (bridge/markets-bloomberg.mjs bloombergSecurity): no control characters
# and no quotes; the bridge has already normalised the yellow key.
SECURITY_RE = re.compile(r"^[A-Za-z0-9 ./=:+&'-]{1,64}$")
MAX_SECURITIES = 50
MAX_FIELDS = 60
MAX_OVERRIDES = 8
# IntradayBarRequest (Bloomberg Core Developer Guide, Intraday Bar): one security and one event type per request.
# The guide's event types are TRADE, BID, ASK, BEST_BID and BEST_ASK. Bid ticks are published as BID or BEST_BID
# depending on the exchange. Equities, equity indices and commodities usually answer TRADE. A currency is quoted,
# so TRADE is often empty and BID is the bar. The first of these with at least one bar is the answer.
INTRADAY_EVENTS = ("TRADE", "BID", "BEST_BID")
MAX_INTRADAY_DAYS = 5
# Per-event wait for one request's answer, and the whole request's deadline (the bridge has its own, longer one).
EVENT_MS = 4000
REQUEST_SECONDS = 9.0
# blpapi responseError categories that mean "this request was wrong", not "the session is broken".
BAD_INPUT = {"BAD_ARGS", "BAD_SEC", "BAD_FLD"}
# Spoken lookup (Bloomberg.lookup). The search runs without a yellow-key filter since 2026-12-15 (asset classes), so
# "bitcoin" finds XBTUSD Curncy and "S&P 500" finds SPX Index. 100 rows: unfiltered, "Facebook" spent 25 of its first 50
# rows on custom indices, CDS and preferreds; 100 rows still held 75 equity lines (live Terminal, 2026-12-15).
LOOKUP_RESULTS = 100
# The parse-key tags instrumentListRequest answers with ("XBTUSD<crncy>") -> the yellow key of a security string.
PARSE_KEYS = {"equity": "Equity", "index": "Index", "crncy": "Curncy", "curncy": "Curncy", "cmdty": "Comdty",
              "comdty": "Comdty", "govt": "Govt", "corp": "Corp", "mtge": "Mtge", "muni": "Muni", "pfd": "Pfd",
              "mmkt": "M-Mkt", "m-mkt": "M-Mkt"}
# Reference fields that say what a search row is. FieldInfoRequest on the live Terminal, 2026-12-15:
# SECURITY_TYP "Security Type" ("Common Stock", "ETP", "Equity WRT", "Private Comp", "ADR"), SECURITY_TYP2 "Security
# Type 2" ("Common Stock", "Mutual Fund", "Warrant", "Option", "Depositary Receipt", "REIT", "Unit"), ID_BB_COMPANY
# "Bloomberg Company Identifier" (Int32), EQY_PRIM_SECURITY_TICKER "Primary Security Ticker",
# EQY_PRIM_SECURITY_COMP_EXCH "Primary Security Composite Exchange Code", COMPOSITE_EXCH_CODE "Composite Exchange
# Code" (ABEA GY -> GR, GOOGL UW -> US). For the other asset classes (BDP on the live Terminal, 2026-12-15): CRNCY
# "Currency" and BASE_CRNCY "Base Currency" name a pair's two sides (XBTUSD Curncy: CROSS / CRYPTO, base XBT, crncy
# USD; XAU Curncy: SPOT / SPOT, crncy XAU, base USD). The app derives the asset class from these
# (app/src/markets-asset-class.ts bloombergClass). A field that does not apply to a security is simply left out.
LOOKUP_FIELDS = ["SECURITY_TYP", "SECURITY_TYP2", "ID_BB_COMPANY", "EQY_PRIM_SECURITY_TICKER",
                 "EQY_PRIM_SECURITY_COMP_EXCH", "COMPOSITE_EXCH_CODE", "CRNCY", "BASE_CRNCY"]
# Groups whose primary listing is worth adding when the search did not return it.
EQUITY_GROUPS = {"Common Stock", "Depositary Receipt", "REIT", "Unit"}
MAX_PRIMARY_ADDS = 10


class WorkerError(Exception):
    """A failure with a stable code for the bridge; `reset` drops the session so the next request starts a new one."""

    def __init__(self, code: str, message: str, reset: bool = False) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.reset = reset


def short(text: object, limit: int = 160) -> str:
    # Messages go to the bridge log and the phone: one line, bounded, printable ASCII only.
    flat = re.sub(r"[^ -~]", "?", " ".join(str(text).split()))
    return flat[:limit]


class Bloomberg:
    def __init__(self, blpapi: Any, host: str, port: int, connect_ms: int) -> None:
        self.blpapi = blpapi
        self.host = host
        self.port = port
        self.connect_ms = connect_ms
        self.session: Any = None
        self.fields_open = False

    def start(self) -> Any:
        """The open session, started on first use. Raises terminal-offline / not-logged-in."""
        if self.session is not None:
            return self.session
        blpapi = self.blpapi
        opts = blpapi.SessionOptions()
        opts.setServerHost(self.host)
        opts.setServerPort(self.port)
        # One attempt: the bridge has already seen the port answer (a TCP probe), so a failure here is a real one,
        # and three attempts would hold the glasses' refresh for about a minute (measured 2026-12-10: 3 x ~20 s).
        opts.setNumStartAttempts(1)
        opts.setAutoRestartOnDisconnection(True)
        try:
            opts.setConnectTimeout(self.connect_ms)
        except Exception:  # Older blpapi builds have no connect timeout; the bridge's deadline still applies.
            pass
        session = blpapi.Session(opts)
        try:
            started = session.start()
        except blpapi.Exception as error:  # type: ignore[attr-defined]
            raise WorkerError("terminal-offline", short(error)) from error
        if not started:
            raise WorkerError("terminal-offline", "the Bloomberg session did not start")
        try:
            opened = session.openService("//blp/refdata")
        except blpapi.Exception as error:  # type: ignore[attr-defined]
            opened = False
        if not opened:
            self.stop_session(session)
            raise WorkerError("not-logged-in", "the reference data service did not open")
        self.session = session
        self.fields_open = False
        return session

    @staticmethod
    def stop_session(session: Any) -> None:
        try:
            session.stop()
        except Exception:
            pass

    def reset(self) -> None:
        if self.session is not None:
            self.stop_session(self.session)
        self.session = None
        self.fields_open = False

    def drain(self, queue: Any, soft_security: bool = False) -> list | None:
        """Every message of one request, until its RESPONSE. Raises timeout / bad-request / not-entitled / failed.

        With soft_security, a BAD_SEC response is None instead of an error (an unknown intraday security).
        """
        blpapi = self.blpapi
        deadline = time.monotonic() + REQUEST_SECONDS
        messages: list = []
        while True:
            left_ms = int((deadline - time.monotonic()) * 1000)
            if left_ms <= 0:
                raise WorkerError("timeout", "Bloomberg did not answer in time", reset=True)
            event = queue.nextEvent(min(EVENT_MS, left_ms))
            kind = event.eventType()
            if kind == blpapi.Event.TIMEOUT:
                continue
            batch = list(event)
            if kind == blpapi.Event.REQUEST_STATUS:
                for message in batch:
                    if message.messageType() == blpapi.Names.REQUEST_FAILURE:
                        raise WorkerError("failed", "Bloomberg request failed", reset=True)
                continue
            for message in batch:
                if soft_security and self.bad_security(message):
                    return None
                self.raise_response_error(message)
                messages.append(message)
            if kind == blpapi.Event.RESPONSE:
                return messages

    @staticmethod
    def bad_security(message: Any) -> bool:
        if not message.hasElement("responseError"):
            return False
        error = message.getElement("responseError")
        category = error.getElementAsString("category") if error.hasElement("category") else ""
        return category.upper() == "BAD_SEC"

    @staticmethod
    def raise_response_error(message: Any) -> None:
        if not message.hasElement("responseError"):
            return
        error = message.getElement("responseError")
        category = error.getElementAsString("category") if error.hasElement("category") else ""
        text = error.getElementAsString("message") if error.hasElement("message") else category
        category = category.upper()
        if category in BAD_INPUT:
            raise WorkerError("bad-request", short(text))
        if category == "NO_AUTH":
            raise WorkerError("not-entitled", short(text))
        if "LOGIN" in text.upper() or "LOGGED" in text.upper():
            raise WorkerError("not-logged-in", short(text), reset=True)
        raise WorkerError("failed", short(text), reset=True)

    def send(self, request: Any, soft_security: bool = False) -> list | None:
        queue = self.blpapi.EventQueue()
        self.session.sendRequest(request, eventQueue=queue)
        return self.drain(queue, soft_security=soft_security)

    def lookup(self, query: str) -> list[dict[str, str]]:
        """Instrument search over every asset class, then BDPs that say what each row is (docs/markets.md,
        "Spoken lookup" and "Asset classes").

        The search ranks every venue line of every issuer: for "Alphabet" the first 12 rows held GOOGL US but also
        the Tradegate and Xetra lines, and for "Facebook" META US was followed by leveraged ETPs. LOOKUP_FIELDS let
        the app derive each row's asset class, keep one line per issuer (its primary listing) and one pair per
        currency. A failed BDP keeps the plain equity rows (the app then ranks by name, as before) and drops the
        rest, which cannot be classed without it.
        """
        session = self.start()
        if not session.openService("//blp/instruments"):
            raise WorkerError("not-entitled", "the instrument service did not open")
        request = session.getService("//blp/instruments").createRequest("instrumentListRequest")
        request.set("query", query)
        request.set("maxResults", LOOKUP_RESULTS)
        # No yellowKeyFilter: the default (YK_FILTER_NONE) searches equities, currencies, indices, commodities and
        # bonds in one request, ranked together by Bloomberg.
        results: list[dict[str, str]] = []
        for message in self.send(request) or []:
            if not message.hasElement("results"):
                continue
            for result in message.getElement("results").values():
                if result.hasElement("security") and result.hasElement("description"):
                    name = " ".join(result.getElementAsString("description").split())
                    results.append({"symbol": result.getElementAsString("security"), "name": name[:96]})
        results = [row for row in (self.security_row(row) for row in results[:LOOKUP_RESULTS]) if row]
        try:
            self.describe(results)
        except WorkerError as error:
            if error.reset:
                raise
        except Exception:  # A blpapi surprise in the enrichment must not cost the search answer itself.
            pass
        # A non-equity row is useful only once its reference data says what it is; an equity row is still ranked by
        # name when the BDP failed (the behaviour before asset classes).
        return [row for row in results if row["symbol"].endswith(" Equity") or row.get("described")]

    @staticmethod
    def security_row(row: dict[str, str]) -> dict[str, str] | None:
        """A search row with its parse key turned into a security string ("XBTUSD<crncy>" -> "XBTUSD Curncy").

        Dropped: an unknown parse key; a Bloomberg custom index (ticker starting with "." such as ".FBCAP G", a user's
        own basket); the ticker-level aggregate rows ("GOOGL<corp>", description "... (Multiple Matches)" - one word
        before a fixed-income key is the issuer's ticker, not an instrument, and BDP answers unknown security).
        """
        match = re.fullmatch(r"(.+?)\s*<([a-z-]+)>", row["symbol"].strip(), flags=re.I)
        key = PARSE_KEYS.get(match.group(2).lower()) if match else None
        if not match or not key:
            return None
        ticker = " ".join(match.group(1).split())
        if ticker.startswith("."):
            return None
        security = f"{ticker} {key}"
        if not SECURITY_RE.fullmatch(security):
            return None
        return {**row, "symbol": security}

    def describe(self, rows: list[dict[str, str]]) -> None:
        """Add type, group, company, primary, composite, currency and base to each row in place (and "described" when
        the BDP answered for it); append missing primary listings.

        Field names checked on the live Terminal with FieldInfoRequest on 2026-12-15 (docs/markets.md).
        """
        securities = {}
        for row in rows:
            security = row["symbol"]
            # Option rows ("GOOGL US 12/31/26 P250 Equity") are not one of the two-part equity forms: skipped here and
            # dropped by the bridge. The other yellow keys have one-part tickers ("XBTUSD Curncy", "SPX Index").
            if security.endswith(" Equity") and not re.fullmatch(r"[^ ]+ [A-Za-z0-9]{2} Equity", security):
                continue
            if not security.endswith(" Equity") and not re.fullmatch(r"[^ ]+(?: [^ ]+)? (?:Index|Curncy|Comdty|Govt|Corp|Mtge|Muni|Pfd|M-Mkt)", security):
                continue
            securities[security] = row
        if not securities:
            return
        # One BDP holds MAX_SECURITIES; the 100 search rows take at most two, sent one after the other.
        data: dict = {}
        names = list(securities)
        for start in range(0, len(names), MAX_SECURITIES):
            chunk, _ = self.bdp(names[start:start + MAX_SECURITIES], LOOKUP_FIELDS, {})
            data.update(chunk)
        primaries: dict[str, dict[str, str]] = {}
        for security, row in securities.items():
            values = data.get(security) or {}
            if values.get("_error"):
                continue
            self.tag(row, values)
            row["described"] = "1"
            primary = row.get("primary")
            if primary and row.get("group") in EQUITY_GROUPS:
                primaries.setdefault(primary + " Equity", row)
        missing = [security for security in primaries if security not in securities][:MAX_PRIMARY_ADDS]
        if not missing:
            return
        extra, _ = self.bdp(missing, ["NAME", *LOOKUP_FIELDS], {})
        for security in missing:
            values = extra.get(security) or {}
            name = values.get("NAME")
            if values.get("_error") or not isinstance(name, str) or not name.strip():
                continue
            row = {"symbol": security, "name": " ".join(name.split())[:96], "described": "1"}
            self.tag(row, values)
            rows.append(row)

    @staticmethod
    def tag(row: dict[str, str], values: dict) -> None:
        def text(field: str) -> str:
            value = values.get(field)
            # ID_BB_COMPANY is an Int32; the rest are strings. Anything else (None, NaN) is left out.
            if isinstance(value, bool) or value is None:
                return ""
            return short(value, 40).strip()

        for key, field in (("type", "SECURITY_TYP"), ("group", "SECURITY_TYP2"), ("company", "ID_BB_COMPANY"),
                           ("composite", "COMPOSITE_EXCH_CODE"), ("currency", "CRNCY"), ("base", "BASE_CRNCY")):
            value = text(field)
            if value:
                row[key] = value
        ticker, exchange = text("EQY_PRIM_SECURITY_TICKER"), text("EQY_PRIM_SECURITY_COMP_EXCH")
        if ticker and exchange and re.fullmatch(r"[A-Za-z0-9./*-]{1,20}", ticker) and re.fullmatch(r"[A-Za-z0-9]{2}", exchange):
            row["primary"] = f"{ticker} {exchange}"

    def ref_request(self, kind: str, securities: list[str], fields: list[str], overrides: dict[str, str]) -> Any:
        session = self.start()
        request = session.getService("//blp/refdata").createRequest(kind)
        for security in securities:
            request.append("securities", security)
        for field in fields:
            request.append("fields", field)
        if overrides:
            element = request.getElement("overrides")
            for key, value in overrides.items():
                override = element.appendElement()
                override.setElement("fieldId", key)
                override.setElement("value", value)
        return request

    def bdp(self, securities: list[str], fields: list[str], overrides: dict[str, str], bulk: bool = False) -> tuple[dict, bool]:
        """Reference data (BDP). Returns ({security: {field: value, '_error'?, '_errors'?}}, utc)."""
        request = self.ref_request("ReferenceDataRequest", securities, fields, overrides)
        # Times in UTC, so the bridge can label them without guessing the Terminal's time zone setting.
        utc = True
        try:
            request.set("useUTCTime", True)
        except Exception:
            utc = False
        result: dict = {}
        for message in self.send(request):
            if not message.hasElement("securityData"):
                continue
            rows = message.getElement("securityData")
            for i in range(rows.numValues()):
                row = rows.getValueAsElement(i)
                security = row.getElementAsString("security")
                if row.hasElement("securityError"):
                    result[security] = {"_error": "unknown security"}
                    continue
                values: dict = {}
                data = row.getElement("fieldData") if row.hasElement("fieldData") else None
                for field in fields:
                    element = data.getElement(field) if data is not None and data.hasElement(field) else None
                    read = self.bulk_rows if bulk else self.value
                    values[field] = read(element) if element is not None else None
                if row.hasElement("fieldExceptions"):
                    problems = {}
                    exceptions = row.getElement("fieldExceptions")
                    for j in range(exceptions.numValues()):
                        item = exceptions.getValueAsElement(j)
                        field = item.getElementAsString("fieldId")
                        reason = ""
                        if item.hasElement("errorInfo"):
                            info = item.getElement("errorInfo")
                            reason = info.getElementAsString("message") if info.hasElement("message") else ""
                        problems[field] = short(reason, 80)
                    if problems:
                        values["_errors"] = problems
                result[security] = values
        return result, utc

    def named_values(self, row: Any) -> dict:
        return {str(column.name()): self.value(column) for column in row.elements()}

    def bulk_rows(self, element: Any) -> list[dict] | None:
        if not element.isArray() or element.datatype() != self.blpapi.DataType.SEQUENCE:
            return None
        return [self.named_values(element.getValueAsElement(i)) for i in range(element.numValues())]

    def bdh(self, securities: list[str], fields: list[str], overrides: dict[str, str],
            period: str, start: str, end: str, currency: str | None, adjustment: str = "FISCAL") -> dict:
        request = self.ref_request("HistoricalDataRequest", securities, fields, overrides)
        request.set("periodicityAdjustment", adjustment)
        request.set("periodicitySelection", period)
        request.set("startDate", start)
        request.set("endDate", end)
        if currency:
            request.set("currency", currency)
        result: dict = {}
        for message in self.send(request):
            if not message.hasElement("securityData"):
                continue
            security = message.getElement("securityData")
            symbol = security.getElementAsString("security")
            if security.hasElement("securityError"):
                result[symbol] = {"_error": "unknown security"}
            elif security.hasElement("fieldData"):
                rows = security.getElement("fieldData")
                result.setdefault(symbol, []).extend(self.named_values(rows.getValueAsElement(i))
                                                     for i in range(rows.numValues()))
        return result

    def intraday(self, security: str, interval: int, start: dt.datetime, end: dt.datetime) -> dict:
        """Intraday bars for one security. TRADE first; BID then BEST_BID when that type has no bars.

        A BAD_SEC answer stops the fallback (the security is unknown). Times in the bars are UTC.
        """
        tried: list[str] = []
        for event in INTRADAY_EVENTS:
            bars = self.intraday_once(security, event, interval, start, end)
            tried.append(event)
            if bars is None:
                return {"_error": "unknown security", "bars": [], "eventType": event, "tried": tried}
            if bars:
                return {"bars": bars, "eventType": event, "tried": tried}
        return {"bars": [], "eventType": tried[-1], "tried": tried}

    def intraday_once(self, security: str, event: str, interval: int, start: dt.datetime, end: dt.datetime) -> list | None:
        """One IntradayBarRequest. None means the security was rejected; [] means that event type had no bars."""
        session = self.start()
        request = session.getService("//blp/refdata").createRequest("IntradayBarRequest")
        request.set("security", security)
        request.set("eventType", event)
        request.set("interval", interval)
        # Naive UTC, as the Desktop API's intraday datetimes are UTC (Core Developer Guide).
        request.set("startDateTime", start)
        request.set("endDateTime", end)
        request.set("gapFillInitialBar", False)
        messages = self.send(request, soft_security=True)
        if messages is None:
            return None
        return self.read_bars(messages)

    def read_bars(self, messages: list) -> list:
        bars: list = []
        for message in messages:
            if not message.hasElement("barData"):
                continue
            data = message.getElement("barData")
            if not data.hasElement("barTickData"):
                continue
            rows = data.getElement("barTickData")
            for i in range(rows.numValues()):
                row = rows.getValueAsElement(i)
                stamp = self.bar_time(row)
                close = self.bar_number(row, "close")
                if stamp is None or close is None:
                    continue
                bars.append({"time": stamp, "open": self.bar_number(row, "open"), "high": self.bar_number(row, "high"),
                             "low": self.bar_number(row, "low"), "close": close, "volume": self.bar_number(row, "volume")})
        return bars

    def bar_time(self, row: Any) -> str | None:
        if not row.hasElement("time"):
            return None
        try:
            text = iso(row.getElement("time").getValueAsDatetime())
        except Exception:
            return None
        if not text or "T" not in text:
            return None
        # Intraday bar times are UTC. A naive datetime from blpapi has no offset; treat it as UTC.
        return text if text.endswith("Z") else text + "Z"

    def bar_number(self, row: Any, name: str) -> float | None:
        if not row.hasElement(name):
            return None
        element = row.getElement(name)
        try:
            if element.isNull():
                return None
        except Exception:
            pass
        try:
            number = float(element.getValueAsFloat())
        except Exception:
            try:
                number = float(element.getValueAsInteger())
            except Exception:
                return None
        if math.isnan(number) or math.isinf(number):
            return None
        return number

    def value(self, element: Any) -> Any:
        """One scalar as JSON. Arrays and sequences are not requested by the bridge and come back as None."""
        blpapi = self.blpapi
        try:
            if element.isArray() or element.isNull():
                return None
        except Exception:
            return None
        kind = element.datatype()
        try:
            if kind in (blpapi.DataType.FLOAT32, blpapi.DataType.FLOAT64):
                number = element.getValueAsFloat()
                return None if math.isnan(number) or math.isinf(number) else number
            if kind in (blpapi.DataType.INT32, blpapi.DataType.INT64):
                return element.getValueAsInteger()
            if kind == blpapi.DataType.BOOL:
                return element.getValueAsBool()
            if kind in (blpapi.DataType.DATE, blpapi.DataType.TIME, blpapi.DataType.DATETIME):
                return iso(element.getValueAsDatetime())
            if kind in (blpapi.DataType.STRING, blpapi.DataType.CHAR, blpapi.DataType.ENUMERATION):
                return element.getValueAsString()
        except Exception:
            return None
        return None

    def fieldinfo(self, fields: list[str]) -> dict:
        """FLDS metadata for each mnemonic: {mnemonic: {datatype, description} | {error}} (the live field check)."""
        session = self.start()
        if not self.fields_open:
            if not session.openService("//blp/apiflds"):
                raise WorkerError("failed", "the field service did not open")
            self.fields_open = True
        request = session.getService("//blp/apiflds").createRequest("FieldInfoRequest")
        for field in fields:
            request.append("id", field)
        result: dict = {}
        for message in self.send(request):
            if not message.hasElement("fieldData"):
                continue
            rows = message.getElement("fieldData")
            for i in range(rows.numValues()):
                row = rows.getValueAsElement(i)
                key = row.getElementAsString("id") if row.hasElement("id") else "?"
                if row.hasElement("fieldError"):
                    result[key] = {"error": "not a field"}
                    continue
                info = row.getElement("fieldInfo")
                read = lambda name: info.getElementAsString(name) if info.hasElement(name) else ""  # noqa: E731
                result[read("mnemonic") or key] = {"datatype": read("datatype"), "description": short(read("description"), 80)}
        return result


def iso(value: Any) -> str | None:
    if isinstance(value, dt.datetime):
        if value.tzinfo is not None:
            value = value.astimezone(dt.timezone.utc).replace(tzinfo=None)
            return value.isoformat(timespec="seconds") + "Z"
        return value.isoformat(timespec="seconds")
    if isinstance(value, dt.date):
        return value.isoformat()
    if isinstance(value, dt.time):
        return value.replace(tzinfo=None).isoformat(timespec="seconds")
    return None


def strings(value: Any, pattern: re.Pattern[str], limit: int) -> list[str]:
    if not isinstance(value, list) or not 0 < len(value) <= limit:
        raise WorkerError("bad-request", "bad list")
    if not all(isinstance(item, str) and pattern.fullmatch(item) for item in value):
        raise WorkerError("bad-request", "bad item")
    return value


def overrides_of(value: Any) -> dict[str, str]:
    if value is None:
        return {}
    if not isinstance(value, dict) or len(value) > MAX_OVERRIDES:
        raise WorkerError("bad-request", "bad overrides")
    for key, item in value.items():
        if not FIELD_RE.fullmatch(key) or not isinstance(item, str) or not re.fullmatch(r"[A-Za-z0-9 ._-]{1,20}", item):
            raise WorkerError("bad-request", "bad override")
    return value


_UTC_RE = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$")


def parse_utc(value: Any) -> dt.datetime:
    if not isinstance(value, str) or not _UTC_RE.fullmatch(value):
        raise WorkerError("bad-request", "bad date")
    try:
        return dt.datetime.strptime(value[:19], "%Y-%m-%dT%H:%M:%S").replace(tzinfo=dt.timezone.utc)
    except ValueError as error:
        raise WorkerError("bad-request", "bad date") from error


def intraday_window(request: dict) -> tuple[str, int, dt.datetime, dt.datetime]:
    """The security, the interval (1-60 minutes) and a UTC window of at most five days. End datetimes are naive UTC."""
    security = request.get("security")
    if not isinstance(security, str) or not SECURITY_RE.fullmatch(security):
        raise WorkerError("bad-request", "bad security")
    interval = request.get("interval")
    if type(interval) is not int or not 1 <= interval <= 60:
        raise WorkerError("bad-request", "bad interval")
    start, end = parse_utc(request.get("start")), parse_utc(request.get("end"))
    if end < start or (end - start).total_seconds() > MAX_INTRADAY_DAYS * 86400:
        raise WorkerError("bad-request", "bad date range")
    return security, interval, start.replace(tzinfo=None), end.replace(tzinfo=None)


def handle(bloomberg: Bloomberg, request: dict) -> dict:
    op = request.get("op")
    if op == "ping":
        bloomberg.start()
        return {"session": "ready"}
    if op == "lookup":
        query = request.get("query")
        if (not isinstance(query, str) or not 1 <= len(query) <= 79 or not query[0].isalnum()
                or not all(c.isalnum() or c in " .'’/&-" for c in query)):
            raise WorkerError("bad-request", "bad security lookup")
        return {"results": bloomberg.lookup(query)}
    if op in ("bdp", "bds", "bdh"):
        securities = strings(request.get("securities"), SECURITY_RE, MAX_SECURITIES)
        fields = strings(request.get("fields"), FIELD_RE, MAX_FIELDS)
        overrides = overrides_of(request.get("overrides"))
        if op == "bdh":
            period, currency = request.get("period"), request.get("currency")
            if period not in ("YEARLY", "QUARTERLY", "WEEKLY", "MONTHLY", "DAILY"):
                raise WorkerError("bad-request", "bad period")
            adjustment = request.get("adjustment")
            if adjustment is None:
                adjustment = "ACTUAL" if period in ("WEEKLY", "MONTHLY", "DAILY") else "FISCAL"
            elif adjustment not in ("FISCAL", "ACTUAL"):
                raise WorkerError("bad-request", "bad adjustment")
            if currency is not None and (not isinstance(currency, str) or not re.fullmatch(r"[A-Za-z]{3}", currency)):
                raise WorkerError("bad-request", "bad currency")
            dates = []
            for key in ("start", "end"):
                value = request.get(key)
                try:
                    if not isinstance(value, str) or not re.fullmatch(r"[0-9]{8}", value):
                        raise ValueError()
                    dates.append(dt.datetime.strptime(value, "%Y%m%d").date())
                except ValueError as error:
                    raise WorkerError("bad-request", "bad date") from error
            if not 0 <= (dates[1] - dates[0]).days <= 3660:
                raise WorkerError("bad-request", "bad date range")
            return {"data": bloomberg.bdh(securities, fields, overrides, period, request["start"], request["end"], currency, adjustment)}
        data, utc = bloomberg.bdp(securities, fields, overrides, bulk=op == "bds")
        return {"data": data, "utc": utc}
    if op == "intraday":
        security, interval, start, end = intraday_window(request)
        return {"data": bloomberg.intraday(security, interval, start, end), "utc": True}
    if op == "fieldinfo":
        return {"data": bloomberg.fieldinfo(strings(request.get("fields"), FIELD_RE, MAX_FIELDS))}
    raise WorkerError("bad-request", "unknown op")


def main() -> None:
    # blpapi's native library logs to the process's stdout/stderr. Keep a private handle to the real stdout for the
    # protocol, then point fd 1 at stderr (which the bridge discards), so a library line can never break a JSON line.
    with os.fdopen(os.dup(1), "w", encoding="utf-8", newline="\n") as protocol:
        os.dup2(2, 1)

        def emit(value: dict) -> None:
            print(json.dumps(value, ensure_ascii=True, allow_nan=False), file=protocol, flush=True)

        try:
            host, port, connect_ms = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
        except (IndexError, ValueError):
            emit({"ready": False, "error": "bad-request"})
            return
        try:
            import blpapi  # noqa: PLC0415 - imported here so a missing package is an answer, not a crash
        except Exception:
            emit({"ready": False, "error": "no-blpapi"})
            return
        bloomberg = Bloomberg(blpapi, host, port, connect_ms)
        emit({"ready": True, "blpapi": short(getattr(blpapi, "__version__", "?"), 20)})
        for line in sys.stdin:
            request_id = None
            try:
                request = json.loads(line)
                if not isinstance(request, dict):
                    raise WorkerError("bad-request", "not an object")
                request_id = request.get("id")
                emit({"id": request_id, "ok": True, **handle(bloomberg, request)})
            except WorkerError as error:
                if error.reset:
                    bloomberg.reset()
                emit({"id": request_id, "ok": False, "error": error.code, "message": error.message})
            except json.JSONDecodeError:
                emit({"id": None, "ok": False, "error": "bad-request", "message": "not JSON"})
            except Exception as error:  # Any other blpapi failure: answer it and start a fresh session next time.
                bloomberg.reset()
                emit({"id": request_id, "ok": False, "error": "failed", "message": short(error)})
        bloomberg.reset()


if __name__ == "__main__":
    main()
