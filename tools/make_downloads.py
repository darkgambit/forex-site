"""Make the two downloads the lessons link to (topics 3.5, 3.6 and every 4.3 / 4.4):
  assets/downloads/backtest-log.xlsx   log + the four key numbers from lesson 3.5.2
  assets/downloads/trading-plan.docx   the one-page plan from lesson 3.6.2

Usage: python3 -I tools/make_downloads.py
"""
import os
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.worksheet.datavalidation import DataValidation
import docx
from docx.shared import Pt, RGBColor, Cm

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "downloads")
GREEN = "00463C"
ROWS = 200


def backtest():
    wb = Workbook()
    ws = wb.active
    ws.title = "Log"
    head = ["Trade", "Date", "Market", "Buy or sell", "Result (R)", "Note", "Running total (R)", "Highest so far (R)", "Drop from high (R)"]
    ws.append(head)
    hfill = PatternFill("solid", fgColor=GREEN)
    for c in ws[1]:
        c.font = Font(bold=True, color="FFFFFF")
        c.fill = hfill
        c.alignment = Alignment(vertical="center", wrap_text=True)
    ws.row_dimensions[1].height = 32
    thin = Side(style="thin", color="DFE5E2")
    for r in range(2, ROWS + 2):
        ws.cell(r, 1, r - 1)
        # helper columns: running total, highest point so far (starting at 0), drop from that high
        ws.cell(r, 7, f'=IF(E{r}="","",SUM($E$2:E{r}))')
        ws.cell(r, 8, f'=IF(E{r}="","",MAX(0,MAX($G$2:G{r})))')
        ws.cell(r, 9, f'=IF(E{r}="","",G{r}-H{r})')
        for c in range(1, 10):
            ws.cell(r, c).border = Border(bottom=thin)
        ws.cell(r, 5).number_format = '+0.0"R";-0.0"R";0.0"R"'
        for c in (7, 8, 9):
            ws.cell(r, c).number_format = '+0.0;-0.0;0.0'
            ws.cell(r, c).font = Font(color="52605B")
        ws.cell(r, 2).number_format = "yyyy-mm-dd"
    dv = DataValidation(type="list", formula1='"Buy,Sell"', allow_blank=True)
    ws.add_data_validation(dv)
    dv.add(f"D2:D{ROWS + 1}")
    for col, w in zip("ABCDEFGHI", (7, 12, 12, 11, 11, 40, 16, 16, 16)):
        ws.column_dimensions[col].width = w
    ws.freeze_panes = "A2"

    s = wb.create_sheet("Key numbers", 0)
    s["A1"] = "Backtest log: the four key numbers"
    s["A1"].font = Font(bold=True, size=16, color=GREEN)
    s["A2"] = "Log every setup your rules find on the Log sheet, wins and losses. These numbers update by themselves."
    s["A2"].font = Font(color="52605B")
    rng = f"Log!E2:E{ROWS + 1}"
    rows = [
        ("Trades logged", f"=COUNT({rng})", "0"),
        ("Wins", f'=COUNTIF({rng},">0")', "0"),
        ("1. Win rate", f'=IF(B4=0,"",B5/B4)', "0%"),
        ("Total result", f"=SUM({rng})", '+0.0"R";-0.0"R";0.0"R"'),
        ("2. Average R (expectancy)", f'=IF(B4=0,"",B7/B4)', '+0.00"R";-0.00"R";0.00"R"'),
        ("3. Expectancy above zero?", f'=IF(B4=0,"",IF(B8>0,"Yes: the rules made money in this test","No: rethink your rules"))', "@"),
        ("4. Maximum drawdown", f'=IF(B4=0,"",MIN(Log!I2:I{ROWS + 1}))', '+0.0"R";-0.0"R";0.0"R"'),
    ]
    for k, (label, formula, fmt) in enumerate(rows, start=4):
        s.cell(k, 1, label).font = Font(bold=True)
        c = s.cell(k, 2, formula)
        c.number_format = fmt
        c.font = Font(size=13, bold=True, color=GREEN)
    s["A12"] = "Tip: judge many trades, not one. Test at least 30 to 50 setups before you trust the numbers."
    s["A13"] = "Education only, not financial advice. Trading CFDs carries a high risk of losing money."
    s["A13"].font = Font(italic=True, color="52605B")
    s.column_dimensions["A"].width = 32
    s.column_dimensions["B"].width = 44
    wb.save(os.path.join(OUT, "backtest-log.xlsx"))


def plan():
    d = docx.Document()
    sec = d.sections[0]
    for side in ("left_margin", "right_margin", "top_margin", "bottom_margin"):
        setattr(sec, side, Cm(1.8))
    st = d.styles["Normal"]
    st.font.name = "Calibri"
    st.font.size = Pt(10.5)
    t = d.add_paragraph()
    r = t.add_run("My one-page trading plan")
    r.bold = True
    r.font.size = Pt(20)
    r.font.color.rgb = RGBColor(0x00, 0x46, 0x3C)
    p = d.add_paragraph("Write every rule so it has a clear yes or no answer. “Be careful” can’t be checked. “Risk 1% per trade” can.")
    p.runs[0].italic = True
    parts = [
        ("1. Market and session", ["My market:", "My two timeframes (big chart / entry chart):", "My trading hours (GMT):"]),
        ("2. Strategy rules", ["Trend check:", "Zone (support or resistance):", "Entry signal:", "Stop loss (with ATR buffer):", "Take profit and risk-to-reward:", "Set and forget: once the trade is open, only the stop loss or take profit closes it."]),
        ("3. Risk rules", ["Risk per trade: 1%", "Daily loss limit: 3R. Weekly loss limit: 6R.", "Same-bet check (two trades on one driver):"]),
        ("4. News rule", ["Calendar check before each session:", "Before, during and after big news I will:"]),
        ("5. Routine", ["My pre-session checklist:"]),
        ("6. Journal and review", ["I log every trade (date, market, buy or sell, result in R, note).", "I review my log every (day of the week):"]),
    ]
    for head, lines in parts:
        h = d.add_paragraph()
        hr = h.add_run(head)
        hr.bold = True
        hr.font.size = Pt(12.5)
        hr.font.color.rgb = RGBColor(0x00, 0x46, 0x3C)
        h.paragraph_format.space_before = Pt(8)
        h.paragraph_format.space_after = Pt(2)
        for line in lines:
            q = d.add_paragraph(line + ("  ______________________________" if line.endswith(":") else ""))
            q.paragraph_format.space_after = Pt(2)
    f = d.add_paragraph("Education only, not financial advice. Trading CFDs carries a high risk of losing money.")
    f.runs[0].italic = True
    f.runs[0].font.size = Pt(8.5)
    f.paragraph_format.space_before = Pt(10)
    d.save(os.path.join(OUT, "trading-plan.docx"))


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    backtest()
    plan()
    print("downloads written:", os.listdir(OUT))
