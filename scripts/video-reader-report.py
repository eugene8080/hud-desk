"""Invented annual report PDF for the Reader tour video (docs/video/storyboard-reader.md, scene R11).

Contoso Optics Ltd is an invented company. Every figure below is invented and internally consistent
(the totals are computed here, not typed), so the local model's analysis in the video can be checked
against the page. No real company, broker note or market data is used.

    python scripts/video-reader-report.py [out.pdf]

Default output: .local/store-assets/reader/contoso-optics-annual-report-2025.pdf (gitignored).
Needs reportlab (pip install reportlab). The Reader reads the PDF's text layer (bridge/reader-pdf.mjs),
so every figure is real text, not a picture.
"""
from __future__ import annotations

import sys
from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_OUT = ROOT / ".local" / "store-assets" / "reader" / "contoso-optics-annual-report-2025.pdf"

# ---- Invented figures (USD millions) --------------------------------------------------------------------------------
# Two years, three segments. Revenue grows; the Consumer segment's margin falls; inventory builds, so operating
# cash flow falls although profit rises. These are the points a careful reader should find.
SEGMENTS = {
    # name: (revenue 2024, revenue 2025, operating profit 2024, operating profit 2025)
    "Industrial Sensors": (412.0, 468.0, 78.3, 93.6),
    "Medical Imaging": (265.0, 291.0, 47.7, 55.3),
    "Consumer Eyewear": (188.0, 214.0, 20.7, 12.8),
}
CORPORATE_COST = (-21.0, -23.5)  # unallocated head-office cost, 2024 and 2025
NET_FINANCE = (-6.2, -9.8)       # interest on the larger revolving loan
TAX_RATE = 0.21
SHARES = (120.0, 121.5)          # millions of shares, weighted average
DIVIDEND = (0.40, 0.44)          # per share
# Cash flow items (2024, 2025)
DEPRECIATION = (31.0, 34.0)
WORKING_CAPITAL = (-12.0, -71.0)  # mostly inventory: frames and lenses for a product launch
CAPEX = (-38.0, -62.0)
# Balance sheet at year end (2024, 2025)
CASH_START = 96.0
INVENTORY = (118.0, 176.0)
RECEIVABLES = (131.0, 149.0)
PPE = (240.0, 268.0)
OTHER_ASSETS = (58.0, 61.0)
PAYABLES = (97.0, 104.0)
BORROWINGS = (110.0, 175.0)
OTHER_LIAB = (44.0, 47.0)
# Largest customer share of Industrial Sensors revenue
TOP_CUSTOMER_SHARE = (0.31, 0.38)


def totals() -> dict[str, tuple[float, float]]:
    """Every derived line, computed from the inputs above so the statements tie."""
    rev = tuple(sum(s[i] for s in SEGMENTS.values()) for i in (0, 1))
    op = tuple(sum(s[2 + i] for s in SEGMENTS.values()) + CORPORATE_COST[i] for i in (0, 1))
    pbt = tuple(op[i] + NET_FINANCE[i] for i in (0, 1))
    tax = tuple(-pbt[i] * TAX_RATE for i in (0, 1))
    net = tuple(pbt[i] + tax[i] for i in (0, 1))
    eps = tuple(net[i] / SHARES[i] for i in (0, 1))
    divs = tuple(-DIVIDEND[i] * SHARES[i] for i in (0, 1))
    ocf = tuple(net[i] + DEPRECIATION[i] + WORKING_CAPITAL[i] for i in (0, 1))
    fcf = tuple(ocf[i] + CAPEX[i] for i in (0, 1))
    # Net borrowing: the change in the loan; 2024's opening loan is set so 2024's change is 10.0.
    borrow = (10.0, BORROWINGS[1] - BORROWINGS[0])
    cash_end_2024 = CASH_START + fcf[0] + divs[0] + borrow[0]
    cash_end_2025 = cash_end_2024 + fcf[1] + divs[1] + borrow[1]
    cash = (cash_end_2024, cash_end_2025)
    assets = tuple(cash[i] + INVENTORY[i] + RECEIVABLES[i] + PPE[i] + OTHER_ASSETS[i] for i in (0, 1))
    liab = tuple(PAYABLES[i] + BORROWINGS[i] + OTHER_LIAB[i] for i in (0, 1))
    equity = tuple(assets[i] - liab[i] for i in (0, 1))
    return {"rev": rev, "op": op, "pbt": pbt, "tax": tax, "net": net, "eps": eps, "divs": divs, "ocf": ocf,
            "fcf": fcf, "borrow": borrow, "cash": cash, "assets": assets, "liab": liab, "equity": equity}


def money(value: float) -> str:
    """Accounting style: negatives in brackets, one decimal."""
    return f"({abs(value):,.1f})" if value < 0 else f"{value:,.1f}"


def pct(value: float) -> str:
    return f"{value * 100:.1f}%"


def table(rows: list[list[str]], widths: list[float]) -> Table:
    t = Table(rows, colWidths=widths, hAlign="LEFT")
    t.setStyle(TableStyle([
        ("FONT", (0, 0), (-1, -1), "Helvetica", 9),
        ("FONT", (0, 0), (-1, 0), "Helvetica-Bold", 9),
        ("ALIGN", (1, 0), (-1, -1), "RIGHT"),
        ("LINEBELOW", (0, 0), (-1, 0), 0.6, colors.black),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
        ("TOPPADDING", (0, 0), (-1, -1), 2),
    ]))
    return t


def build(out: Path) -> None:
    t = totals()
    # The balance sheet must balance by construction; check the cash bridge as a guard against an edit mistake.
    if abs(t["assets"][1] - t["liab"][1] - t["equity"][1]) > 1e-9:
        raise AssertionError("balance sheet does not balance")
    if t["cash"][1] <= 0:
        raise AssertionError(f"closing cash is negative ({t['cash'][1]:.1f}); adjust the invented inputs")

    styles = getSampleStyleSheet()
    body = ParagraphStyle("body", parent=styles["BodyText"], fontName="Helvetica", fontSize=10, leading=13.5)
    h1 = ParagraphStyle("h1", parent=styles["Heading1"], fontName="Helvetica-Bold", fontSize=18)
    h2 = ParagraphStyle("h2", parent=styles["Heading2"], fontName="Helvetica-Bold", fontSize=13)
    note = ParagraphStyle("note", parent=body, fontSize=8, textColor=colors.grey)

    rev, op, net, ocf, fcf = t["rev"], t["op"], t["net"], t["ocf"], t["fcf"]
    growth = rev[1] / rev[0] - 1
    margin = (op[0] / rev[0], op[1] / rev[1])
    seg_margin = {name: (s[2] / s[0], s[3] / s[1]) for name, s in SEGMENTS.items()}
    gearing = (t["borrow"][1] and BORROWINGS[1] / t["equity"][1])

    story = [
        Paragraph("Contoso Optics Ltd", h1),
        Paragraph("Annual Report 2025", h2),
        Paragraph("An invented company. All names and figures in this report are fictional and were made for a "
                  "product demonstration.", note),
        Spacer(1, 6 * mm),
        Paragraph("1. Chair's letter", h2),
        Paragraph(
            f"2025 was a year of growth for Contoso Optics. Revenue rose {pct(growth)} to USD {rev[1]:,.1f} million, and "
            f"operating profit reached USD {op[1]:,.1f} million. Industrial Sensors and Medical Imaging both grew "
            f"faster than their markets. Consumer Eyewear sold more frames than ever, but price cuts and the cost of "
            f"launching the new Lumen range reduced its profit. We built stock of frames and lenses ahead of the "
            f"Lumen launch in March 2026, and we drew more on our revolving loan to pay for it and for the new "
            f"coating line in Penang. The Board proposes a dividend of USD {DIVIDEND[1]:.2f} per share, up from "
            f"USD {DIVIDEND[0]:.2f}.", body),
        Spacer(1, 4 * mm),
        Paragraph("2. Financial highlights (USD millions)", h2),
        table([
            ["", "2024", "2025", "Change"],
            ["Revenue", money(rev[0]), money(rev[1]), pct(growth)],
            ["Operating profit", money(op[0]), money(op[1]), pct(op[1] / op[0] - 1)],
            ["Operating margin", pct(margin[0]), pct(margin[1]), f"{(margin[1] - margin[0]) * 100:+.1f} pts"],
            ["Net profit", money(net[0]), money(net[1]), pct(net[1] / net[0] - 1)],
            ["Earnings per share (USD)", f"{t['eps'][0]:.2f}", f"{t['eps'][1]:.2f}", pct(t["eps"][1] / t["eps"][0] - 1)],
            ["Operating cash flow", money(ocf[0]), money(ocf[1]), pct(ocf[1] / ocf[0] - 1)],
            ["Free cash flow", money(fcf[0]), money(fcf[1]), "n/m"],
            ["Dividend per share (USD)", f"{DIVIDEND[0]:.2f}", f"{DIVIDEND[1]:.2f}", pct(DIVIDEND[1] / DIVIDEND[0] - 1)],
        ], [62 * mm, 28 * mm, 28 * mm, 28 * mm]),
        Spacer(1, 4 * mm),
        Paragraph("3. Segment results (USD millions)", h2),
        table([["Segment", "Revenue 2024", "Revenue 2025", "Op. profit 2024", "Op. profit 2025", "Margin 2025"]] + [
            [name, money(s[0]), money(s[1]), money(s[2]), money(s[3]), pct(seg_margin[name][1])]
            for name, s in SEGMENTS.items()
        ] + [["Corporate costs", "", "", money(CORPORATE_COST[0]), money(CORPORATE_COST[1]), ""],
             ["Group", money(rev[0]), money(rev[1]), money(op[0]), money(op[1]), pct(margin[1])]],
            [40 * mm, 24 * mm, 24 * mm, 26 * mm, 26 * mm, 22 * mm]),
        Spacer(1, 3 * mm),
        Paragraph(
            f"Industrial Sensors: the largest customer, a maker of factory robots, took {pct(TOP_CUSTOMER_SHARE[1])} "
            f"of the segment's revenue in 2025 ({pct(TOP_CUSTOMER_SHARE[0])} in 2024). Its supply contract runs to "
            f"June 2026 and is being renegotiated.", body),
        Paragraph(
            f"Consumer Eyewear: margin fell from {pct(seg_margin['Consumer Eyewear'][0])} to "
            f"{pct(seg_margin['Consumer Eyewear'][1])} after price cuts in Europe and launch costs for Lumen.", body),
        PageBreak(),
        Paragraph("4. Income statement (USD millions)", h2),
        table([
            ["", "2024", "2025"],
            ["Revenue", money(rev[0]), money(rev[1])],
            ["Operating profit", money(op[0]), money(op[1])],
            ["Net finance cost", money(NET_FINANCE[0]), money(NET_FINANCE[1])],
            ["Profit before tax", money(t["pbt"][0]), money(t["pbt"][1])],
            ["Income tax (21%)", money(t["tax"][0]), money(t["tax"][1])],
            ["Net profit", money(net[0]), money(net[1])],
            ["Weighted shares (millions)", f"{SHARES[0]:.1f}", f"{SHARES[1]:.1f}"],
            ["Earnings per share (USD)", f"{t['eps'][0]:.2f}", f"{t['eps'][1]:.2f}"],
        ], [70 * mm, 30 * mm, 30 * mm]),
        Spacer(1, 4 * mm),
        Paragraph("5. Cash flow statement (USD millions)", h2),
        table([
            ["", "2024", "2025"],
            ["Net profit", money(net[0]), money(net[1])],
            ["Depreciation", money(DEPRECIATION[0]), money(DEPRECIATION[1])],
            ["Change in working capital", money(WORKING_CAPITAL[0]), money(WORKING_CAPITAL[1])],
            ["Operating cash flow", money(ocf[0]), money(ocf[1])],
            ["Capital expenditure", money(CAPEX[0]), money(CAPEX[1])],
            ["Free cash flow", money(fcf[0]), money(fcf[1])],
            ["Dividends paid", money(t["divs"][0]), money(t["divs"][1])],
            ["Net new borrowing", money(t["borrow"][0]), money(t["borrow"][1])],
            ["Cash at year end", money(t["cash"][0]), money(t["cash"][1])],
        ], [70 * mm, 30 * mm, 30 * mm]),
        Spacer(1, 3 * mm),
        Paragraph(
            f"The change in working capital in 2025 is mainly inventory, which rose from USD {INVENTORY[0]:,.1f} million "
            f"to USD {INVENTORY[1]:,.1f} million.", body),
        Spacer(1, 4 * mm),
        Paragraph("6. Balance sheet at 31 December (USD millions)", h2),
        table([
            ["", "2024", "2025"],
            ["Cash", money(t["cash"][0]), money(t["cash"][1])],
            ["Inventory", money(INVENTORY[0]), money(INVENTORY[1])],
            ["Trade receivables", money(RECEIVABLES[0]), money(RECEIVABLES[1])],
            ["Property, plant and equipment", money(PPE[0]), money(PPE[1])],
            ["Other assets", money(OTHER_ASSETS[0]), money(OTHER_ASSETS[1])],
            ["Total assets", money(t["assets"][0]), money(t["assets"][1])],
            ["Trade payables", money(PAYABLES[0]), money(PAYABLES[1])],
            ["Borrowings (revolving loan)", money(BORROWINGS[0]), money(BORROWINGS[1])],
            ["Other liabilities", money(OTHER_LIAB[0]), money(OTHER_LIAB[1])],
            ["Total liabilities", money(t["liab"][0]), money(t["liab"][1])],
            ["Shareholders' equity", money(t["equity"][0]), money(t["equity"][1])],
        ], [70 * mm, 30 * mm, 30 * mm]),
        Spacer(1, 4 * mm),
        Paragraph("7. Principal risks", h2),
        Paragraph("Customer concentration in Industrial Sensors; demand for the Lumen range; the price of optical "
                  "glass; the interest rate on the revolving loan, which is floating; and currency, as most costs are "
                  "in Malaysian ringgit and most revenue is in US dollars and euros.", body),
        Spacer(1, 6 * mm),
        Paragraph("Contoso Optics Ltd is fictional. This document is a demonstration file for HUD Desk.", note),
    ]
    out.parent.mkdir(parents=True, exist_ok=True)
    SimpleDocTemplate(str(out), pagesize=A4, title="Contoso Optics Ltd - Annual Report 2025",
                      author="HUD Desk demo (invented)", leftMargin=18 * mm, rightMargin=18 * mm,
                      topMargin=16 * mm, bottomMargin=16 * mm).build(story)
    print(f"[video-reader-report] {out} ({out.stat().st_size:,} bytes); revenue {rev[0]:.1f} -> {rev[1]:.1f}, "
          f"op cash flow {ocf[0]:.1f} -> {ocf[1]:.1f}, cash {t['cash'][0]:.1f} -> {t['cash'][1]:.1f}, "
          f"borrowings/equity {gearing:.2f}")


if __name__ == "__main__":
    build(Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_OUT)
