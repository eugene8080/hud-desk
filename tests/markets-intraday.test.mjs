// Intraday chart (2026-12-10; bridge/markets-bloomberg.mjs, bridge/markets-bloomberg.py, docs/markets.md 'Intraday chart').
// Invented bars only. The Python half drives the worker module with a stand-in session: no Terminal and no blpapi.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildIntradayView, exchangeZone, thinPoints } from '../bridge/markets-bloomberg.mjs';

const SCRIPT = fileURLToPath(new URL('../bridge/markets-bloomberg.py', import.meta.url));
const ny = exchangeZone('XNYS', -5);
const bar = (time, close, high = close, low = close, open = close) => ({ time, open, high, low, close, volume: 1 });

test('the session is the latest exchange date, including across local midnight and a weekend', () => {
  const now = Date.parse('2026-12-10T14:40:00.000Z');
  const midnight = buildIntradayView({
    symbol: 'NWTR US Equity', bars: [
      bar('2026-12-10T04:55:00.000Z', 1.25, 2, 0.5, 1),
      bar('2026-12-10T14:30:00.000Z', 3.5, 4, 2.5, 3),
      bar('2026-12-10T14:35:00.000Z', 4, 5, 3, 3.5),
    ], now, zone: ny,
  });
  assert.equal(midnight.session, '2026-12-10');
  assert.equal(midnight.live, true);
  assert.equal(midnight.previousFrom, 'prior-session');
  assert.equal(midnight.previousClose, 1.25);
  assert.equal(midnight.open, 3);
  assert.equal(midnight.high, 5);
  assert.equal(midnight.low, 2.5);
  assert.equal(midnight.last, 4);
  assert.deepEqual(midnight.points.map(point => point.t), ['2026-12-10T14:30:00.000Z', '2026-12-10T14:35:00.000Z']);
  // The same winter offset, with no mapped exchange, keeps the same date.
  const offset = buildIntradayView({
    symbol: 'NWTR US Equity', bars: midnight.points.map(point => bar(point.t, point.close)), now,
    zone: exchangeZone('', -5),
  });
  assert.equal(offset.zone, 'offset');
  assert.equal(offset.session, '2026-12-10');

  const weekend = buildIntradayView({
    symbol: 'NWTR US Equity', now: Date.parse('2026-12-14T13:00:00.000Z'), zone: ny, previousCloseField: 100,
    bars: [
      bar('2026-12-10T21:00:00.000Z', 90),
      bar('2026-12-11T14:30:00.000Z', 95),
      bar('2026-12-11T21:00:00.000Z', 100),
    ],
  });
  assert.equal(weekend.session, '2026-12-11');
  assert.equal(weekend.live, false);
  assert.equal(weekend.previousFrom, 'prior-session');
  assert.equal(weekend.previousClose, 90);
  assert.equal(weekend.points.length, 2);

  const closed = buildIntradayView({
    symbol: 'NWTR US Equity', now: Date.parse('2026-12-10T18:00:00.000Z'), zone: ny, previousCloseField: 40,
    bars: [bar('2026-12-09T21:00:00.000Z', 39), bar('2026-12-10T16:00:00.000Z', 42)],
  });
  assert.equal(closed.session, '2026-12-10');
  assert.equal(closed.live, false);
  assert.equal(closed.previousFrom, 'PX_YEST_CLOSE');
  assert.equal(closed.previousClose, 40);

  const fresh = Date.parse('2026-12-10T15:00:00.000Z');
  const onTime = buildIntradayView({ symbol: 'X', now: fresh, zone: ny, bars: [bar(new Date(fresh - 30 * 60_000).toISOString(), 1)] });
  const late = buildIntradayView({ symbol: 'X', now: fresh, zone: ny, bars: [bar(new Date(fresh - 30 * 60_000 - 1000).toISOString(), 1)] });
  const ahead = buildIntradayView({ symbol: 'X', now: fresh, zone: ny, bars: [bar(new Date(fresh + 60_000).toISOString(), 1)] });
  const tooFar = buildIntradayView({ symbol: 'X', now: fresh, zone: ny, bars: [bar(new Date(fresh + 61_000).toISOString(), 1)] });
  assert.equal(onTime.live, true);
  assert.equal(late.live, false);
  assert.equal(ahead.live, true);
  assert.equal(tooFar.live, false);

  const utc = buildIntradayView({
    symbol: 'EURUSD Curncy', now: Date.parse('2026-12-10T00:35:00.000Z'), zone: exchangeZone(null, null),
    bars: [bar('2026-12-09T23:30:00.000Z', 2), bar('2026-12-10T00:30:00.000Z', 3)],
  });
  assert.equal(utc.zone, 'utc');
  assert.equal(utc.session, '2026-12-10');
  assert.equal(utc.previousClose, 2);
  assert.equal(utc.points.length, 1);
  assert.equal(buildIntradayView({ symbol: 'X', now: fresh, zone: ny, bars: [] }), null);
  assert.equal(buildIntradayView({ symbol: 'X', now: fresh, zone: ny, bars: [{ time: '2026-12-10T15:00:00.000Z', close: null }] }), null);
});

test('a session longer than 120 bars is thinned evenly and the session high still comes from every bar', () => {
  const start = Date.UTC(2026, 11, 10, 14, 30, 0);
  const bars = Array.from({ length: 200 }, (_, i) => bar(new Date(start + i * 60_000).toISOString(), i, i === 50 ? 999 : i, 0, 1));
  const view = buildIntradayView({ symbol: 'CL1 Comdty', now: start + 199 * 60_000, zone: ny, bars });
  assert.equal(view.barCount, 200);
  assert.equal(view.points.length, 120);
  assert.equal(view.points[0].close, 0);
  assert.equal(view.points.at(-1).close, 199);
  assert.equal(view.high, 999);
  assert.equal(view.low, 0);
  assert.ok(view.points.every((point, i, all) => i === 0 || point.t > all[i - 1].t));
  assert.deepEqual(thinPoints(view.points), view.points);
});

function python(source) {
  return new Promise((resolve, reject) => {
    const child = spawn('python', ['-I', '-'], { windowsHide: true });
    let out = '', err = '';
    child.stdout.on('data', chunk => { out += chunk; });
    child.stderr.on('data', chunk => { err += chunk; });
    child.on('error', reject);
    child.on('close', code => code === 0 ? resolve(out) : reject(new Error(err || out || `python exited ${code}`)));
    child.stdin.end(source);
  });
}

test('the intraday op checks the security, the interval and a five-day window, and falls back when TRADE is empty', async () => {
  const path = JSON.stringify(SCRIPT);
  const out = await python(`
import importlib.util, datetime as dt, json
spec = importlib.util.spec_from_file_location("markets_bloomberg", ${path})
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)

class Request:
    def __init__(self):
        self.sets = {}
    def set(self, key, value):
        self.sets[key] = value

class Session(mod.Bloomberg):
    def __init__(self):
        self.sent = []
    def start(self):
        return self
    def getService(self, name):
        assert name == "//blp/refdata"
        return self
    def createRequest(self, kind):
        assert kind == "IntradayBarRequest"
        return Request()
    def send(self, request, soft_security=False):
        assert soft_security is True
        self.sent.append(request.sets)
        return []
    def read_bars(self, messages):
        return []

class Pick(mod.Bloomberg):
    def __init__(self, answers):
        self.answers = answers
        self.calls = []
    def intraday_once(self, security, event, interval, start, end):
        self.calls.append(event)
        return self.answers.get(event, [])

def check(body):
    try:
        mod.handle(Pick({"TRADE": [{"time": "2026-12-10T15:00:00Z", "open": 1.0, "high": 1.0, "low": 1.0, "close": 1.0, "volume": 1.0}]}), body)
        return "ok"
    except mod.WorkerError as error:
        return error.message

session = Session()
start = dt.datetime(2026, 12, 6, 15, 0, 0)
end = dt.datetime(2026, 12, 10, 15, 0, 0)
session.intraday("IBM US Equity", 5, start, end)
one = [{"time": "2026-12-10T15:00:00Z", "open": 1.0, "high": 2.0, "low": 0.5, "close": 1.5, "volume": 3.0}]
bid = Pick({"TRADE": [], "BID": one})
bid_answer = bid.intraday("EURUSD Curncy", 5, start, end)
trade = Pick({"TRADE": one})
trade.intraday("IBM US Equity", 5, start, end)
unknown = Pick({"TRADE": None})
unknown_answer = unknown.intraday("NOPE US Equity", 5, start, end)

class Num:
    def __init__(self, n):
        self.n = n
    def isNull(self):
        return False
    def getValueAsFloat(self):
        return self.n

class When:
    def getValueAsDatetime(self):
        return dt.datetime(2026, 12, 10, 15, 0, 0)

class El:
    def __init__(self, **kw):
        self.kw = kw
    def hasElement(self, name):
        return name in self.kw and self.kw[name] is not None
    def getElement(self, name):
        return self.kw[name]

class Rows:
    def __init__(self, rows):
        self.rows = rows
    def numValues(self):
        return len(self.rows)
    def getValueAsElement(self, i):
        return self.rows[i]

reader = object.__new__(mod.Bloomberg)
parsed = reader.read_bars([El(barData=El(barTickData=Rows([
    El(time=When(), open=Num(1), high=Num(2), low=Num(0.5), close=Num(1.5), volume=Num(9)),
    El(time=When(), close=Num(float("nan"))),
])))])
window = {"security": "IBM US Equity", "interval": 5, "start": "2026-12-06T15:00:00.000Z", "end": "2026-12-10T15:00:00.000Z"}
print(json.dumps({
    "events": [row["eventType"] for row in session.sent],
    "gap": session.sent[0]["gapFillInitialBar"],
    "interval": session.sent[0]["interval"],
    "security": session.sent[0]["security"],
    "start": session.sent[0]["startDateTime"].isoformat(),
    "naive": session.sent[0]["startDateTime"].tzinfo is None,
    "bid": bid.calls,
    "bidType": bid_answer["eventType"],
    "tradeCalls": trade.calls,
    "unknown": unknown_answer.get("_error"),
    "unknownCalls": unknown.calls,
    "parsed": parsed,
    "ok4": check({"op": "intraday", **window}),
    "ok5": check({"op": "intraday", **window, "start": "2026-12-05T15:00:00.000Z"}),
    "over": check({"op": "intraday", **window, "start": "2026-12-05T14:59:59.000Z"}),
    "interval0": check({"op": "intraday", **window, "interval": 0}),
    "interval61": check({"op": "intraday", **window, "interval": 61}),
    "interval60": check({"op": "intraday", **window, "interval": 60}),
    "intervalBool": check({"op": "intraday", **window, "interval": True}),
    "badSecurity": check({"op": "intraday", **window, "security": "IBM US Equity; rm"}),
    "reversed": check({"op": "intraday", **window, "end": "2026-12-06T14:00:00.000Z"}),
}))
`);
  const result = JSON.parse(out);
  assert.deepEqual(result.events, ['TRADE', 'BID', 'BEST_BID']);
  assert.equal(result.gap, false);
  assert.equal(result.interval, 5);
  assert.equal(result.security, 'IBM US Equity');
  assert.equal(result.start, '2026-12-06T15:00:00');
  assert.equal(result.naive, true);
  assert.deepEqual(result.bid, ['TRADE', 'BID']);
  assert.equal(result.bidType, 'BID');
  assert.deepEqual(result.tradeCalls, ['TRADE']);
  assert.equal(result.unknown, 'unknown security');
  assert.deepEqual(result.unknownCalls, ['TRADE']);
  assert.deepEqual(result.parsed, [{ time: '2026-12-10T15:00:00Z', open: 1, high: 2, low: 0.5, close: 1.5, volume: 9 }]);
  assert.equal(result.ok4, 'ok');
  assert.equal(result.ok5, 'ok');
  assert.equal(result.interval60, 'ok');
  assert.equal(result.over, 'bad date range');
  assert.equal(result.interval0, 'bad interval');
  assert.equal(result.interval61, 'bad interval');
  assert.equal(result.intervalBool, 'bad interval');
  assert.equal(result.badSecurity, 'bad security');
  assert.equal(result.reversed, 'bad date range');
});
