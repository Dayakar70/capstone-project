from collections import Counter
from datetime import datetime, timezone
from io import BytesIO
from math import ceil

from openpyxl import Workbook
from openpyxl.chart import BarChart, Reference
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

from app.models import Ticket

NAVY = "0F172A"
HEADER_BG = "1E293B"
BANNER_SUB_BG = "EEF2FF"
BANNER_SUB_FG = "3730A3"
ZEBRA_BG = "F8FAFC"
BORDER_COLOR = "CBD5E1"
MUTED_TEXT = "64748B"

STATUS_STYLES: dict[str, tuple[str, str, str]] = {
    "open": ("EEF2FF", "3730A3", "Open"),
    "in_progress": ("FFFBEB", "B45309", "In Progress"),
    "resolved": ("ECFDF5", "047857", "Resolved"),
    "closed": ("F1F5F9", "475569", "Closed"),
}

PRIORITY_STYLES: dict[str, tuple[str, str, str]] = {
    "critical": ("FFF1F2", "BE123C", "Critical"),
    "high": ("FFFBEB", "B45309", "High"),
    "medium": ("EEF2FF", "4338CA", "Medium"),
    "low": ("ECFDF5", "047857", "Low"),
}

FONT_FAMILY = "Calibri"

_THIN = Side(style="thin", color=BORDER_COLOR)
_CELL_BORDER = Border(left=_THIN, right=_THIN, top=_THIN, bottom=_THIN)
_HEADER_BORDER = Border(left=_THIN, right=_THIN, top=_THIN, bottom=Side(style="medium", color=NAVY))


def _format_dt(dt: datetime | None) -> str:
    if dt is None:
        return ""
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc).strftime("%b %d, %Y %H:%M UTC")


def _estimate_row_height(title: str, description: str) -> float:
    title_lines = max(1, ceil(len(title or "") / 30))
    desc_lines = 0
    for part in (description or "").splitlines() or [""]:
        desc_lines += max(1, ceil(len(part) / 46))
    lines = max(title_lines, desc_lines, 1)
    return min(max(24.0, lines * 15.5 + 8.0), 120.0)


def build_tickets_workbook(
    tickets: list[Ticket],
    *,
    status_filter: str | None = None,
    priority_filter: str | None = None,
    search_filter: str | None = None,
) -> bytes:
    wb = Workbook()
    ws = wb.active
    ws.title = "Tickets Report"
    ws.views.sheetView[0].showGridLines = False

    # Print setup (Landscape, fit width to 1 page)
    ws.page_setup.orientation = ws.ORIENTATION_LANDSCAPE
    ws.page_setup.paperSize = ws.PAPERSIZE_A4
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0

    # Column widths (generous so Excel never clips text)
    col_widths = {
        1: 9,   # ID
        2: 34,  # Title
        3: 50,  # Description
        4: 15,  # Status
        5: 13,  # Priority
        6: 16,  # Category
        7: 19,  # Assignee
        8: 22,  # Created
        9: 22,  # Updated
    }
    for col_idx, width in col_widths.items():
        ws.column_dimensions[get_column_letter(col_idx)].width = width

    # Row 1: Branded Title Banner
    ws.merge_cells("A1:I1")
    title_cell = ws["A1"]
    title_cell.value = "SmartSupport AI — Support Tickets Report"
    title_cell.font = Font(name=FONT_FAMILY, size=16, bold=True, color="FFFFFF")
    title_cell.fill = PatternFill("solid", fgColor=NAVY)
    title_cell.alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws.row_dimensions[1].height = 36

    # Row 2: Subtitle + Active Filters
    generated = datetime.now(timezone.utc).strftime("%b %d, %Y %H:%M UTC")
    active_filters: list[str] = []
    if status_filter:
        active_filters.append(f"Status: {status_filter.replace('_', ' ').title()}")
    if priority_filter:
        active_filters.append(f"Priority: {priority_filter.title()}")
    if search_filter:
        active_filters.append(f'Search: "{search_filter}"')
    filter_text = " | ".join(active_filters) if active_filters else "All tickets"

    ws.merge_cells("A2:I2")
    sub_cell = ws["A2"]
    sub_cell.value = f"Generated: {generated}    •    Filter: {filter_text}    •    Total Records: {len(tickets)}"
    sub_cell.font = Font(name=FONT_FAMILY, size=9.5, italic=True, color=BANNER_SUB_FG)
    sub_cell.fill = PatternFill("solid", fgColor=BANNER_SUB_BG)
    sub_cell.alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws.row_dimensions[2].height = 22
    ws.row_dimensions[3].height = 10

    # Rows 4–5: Executive KPI Cards
    open_cnt = sum(1 for t in tickets if t.status == "open")
    in_prog_cnt = sum(1 for t in tickets if t.status == "in_progress")
    done_cnt = sum(1 for t in tickets if t.status in ("resolved", "closed"))
    crit_active = sum(
        1 for t in tickets if t.priority == "critical" and t.status not in ("resolved", "closed")
    )

    kpis = [
        ("A4:B4", "A5:B5", "TOTAL TICKETS", len(tickets), "EEF2FF", "3730A3"),
        ("C4:C4", "C5:C5", "OPEN", open_cnt, "EFF6FF", "1D4ED8"),
        ("D4:E4", "D5:E5", "IN PROGRESS", in_prog_cnt, "FFFBEB", "B45309"),
        ("F4:G4", "F5:G5", "RESOLVED / CLOSED", done_cnt, "ECFDF5", "047857"),
        ("H4:I4", "H5:I5", "ACTIVE CRITICAL", crit_active, "FFF1F2", "BE123C"),
    ]
    ws.row_dimensions[4].height = 18
    ws.row_dimensions[5].height = 26

    for lbl_rng, val_rng, label, value, bg, fg in kpis:
        l_start, l_end = lbl_rng.split(":")
        v_start, v_end = val_rng.split(":")
        if l_start != l_end:
            ws.merge_cells(lbl_rng)
        if v_start != v_end:
            ws.merge_cells(val_rng)
        fill = PatternFill("solid", fgColor=bg)
        l_cell = ws[l_start]
        l_cell.value = label
        l_cell.font = Font(name=FONT_FAMILY, size=8, bold=True, color=fg)
        l_cell.alignment = Alignment(horizontal="center", vertical="bottom")

        v_cell = ws[v_start]
        v_cell.value = value
        v_cell.font = Font(name=FONT_FAMILY, size=14, bold=True, color=fg)
        v_cell.alignment = Alignment(horizontal="center", vertical="center")

        # Apply borders & fill across merged ranges
        for row_cells in ws[f"{l_start}:{v_end}"]:
            for c in row_cells:
                c.fill = fill
                c.border = Border(
                    left=_THIN if c.column == ws[l_start].column else None,
                    right=_THIN if c.column == ws[l_end].column else None,
                    top=_THIN if c.row == 4 else None,
                    bottom=_THIN if c.row == 5 else None,
                )

    ws.row_dimensions[6].height = 12

    # Row 7: Table Header
    headers = [
        ("ID", "center"),
        ("Title", "left"),
        ("Description", "left"),
        ("Status", "center"),
        ("Priority", "center"),
        ("Category", "center"),
        ("Assignee", "left"),
        ("Created", "center"),
        ("Last Updated", "center"),
    ]
    ws.row_dimensions[7].height = 27
    for idx, (text, align) in enumerate(headers, 1):
        cell = ws.cell(row=7, column=idx, value=text)
        cell.font = Font(name=FONT_FAMILY, size=10, bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor=HEADER_BG)
        cell.alignment = Alignment(horizontal=align, vertical="center")
        cell.border = _HEADER_BORDER

    # Rows 8+: Data rows
    for offset, t in enumerate(tickets):
        r = 8 + offset
        row_bg = ZEBRA_BG if offset % 2 == 1 else "FFFFFF"
        base_fill = PatternFill("solid", fgColor=row_bg)

        status_bg, status_fg, status_label = STATUS_STYLES.get(t.status, ("F1F5F9", "334155", t.status.title()))
        prio_bg, prio_fg, prio_label = PRIORITY_STYLES.get(t.priority, ("F1F5F9", "334155", t.priority.title()))

        c_id = ws.cell(row=r, column=1, value=t.id)
        c_id.number_format = '"#"0'
        c_id.font = Font(name=FONT_FAMILY, size=9.5, bold=True, color=NAVY)
        c_id.alignment = Alignment(horizontal="center", vertical="center")
        c_id.fill = base_fill
        c_id.border = _CELL_BORDER

        c_title = ws.cell(row=r, column=2, value=t.title)
        c_title.font = Font(name=FONT_FAMILY, size=9.5, bold=True, color=NAVY)
        c_title.alignment = Alignment(horizontal="left", vertical="center", wrap_text=True)
        c_title.fill = base_fill
        c_title.border = _CELL_BORDER

        c_desc = ws.cell(row=r, column=3, value=t.description or "—")
        c_desc.font = Font(name=FONT_FAMILY, size=9, color="334155")
        c_desc.alignment = Alignment(horizontal="left", vertical="center", wrap_text=True)
        c_desc.fill = base_fill
        c_desc.border = _CELL_BORDER

        c_status = ws.cell(row=r, column=4, value=status_label)
        c_status.font = Font(name=FONT_FAMILY, size=9, bold=True, color=status_fg)
        c_status.fill = PatternFill("solid", fgColor=status_bg)
        c_status.alignment = Alignment(horizontal="center", vertical="center")
        c_status.border = _CELL_BORDER

        c_prio = ws.cell(row=r, column=5, value=prio_label)
        c_prio.font = Font(name=FONT_FAMILY, size=9, bold=True, color=prio_fg)
        c_prio.fill = PatternFill("solid", fgColor=prio_bg)
        c_prio.alignment = Alignment(horizontal="center", vertical="center")
        c_prio.border = _CELL_BORDER

        c_cat = ws.cell(row=r, column=6, value=(t.category or "General").title())
        c_cat.font = Font(name=FONT_FAMILY, size=9, color="334155")
        c_cat.alignment = Alignment(horizontal="center", vertical="center")
        c_cat.fill = base_fill
        c_cat.border = _CELL_BORDER

        c_assignee = ws.cell(row=r, column=7, value=t.assignee or "Unassigned")
        c_assignee.font = Font(name=FONT_FAMILY, size=9, color=NAVY)
        c_assignee.alignment = Alignment(horizontal="left", vertical="center")
        c_assignee.fill = base_fill
        c_assignee.border = _CELL_BORDER

        c_created = ws.cell(row=r, column=8, value=_format_dt(t.created_at))
        c_created.font = Font(name=FONT_FAMILY, size=8.5, color=MUTED_TEXT)
        c_created.alignment = Alignment(horizontal="center", vertical="center")
        c_created.fill = base_fill
        c_created.border = _CELL_BORDER

        c_updated = ws.cell(row=r, column=9, value=_format_dt(t.updated_at))
        c_updated.font = Font(name=FONT_FAMILY, size=8.5, color=MUTED_TEXT)
        c_updated.alignment = Alignment(horizontal="center", vertical="center")
        c_updated.fill = base_fill
        c_updated.border = _CELL_BORDER

        ws.row_dimensions[r].height = _estimate_row_height(t.title, t.description)

    last_data_row = max(8, 7 + len(tickets))
    if tickets:
        footer_row = last_data_row + 1
        ws.row_dimensions[footer_row].height = 24
        ws.merge_cells(f"A{footer_row}:H{footer_row}")
        f_lbl = ws.cell(row=footer_row, column=1, value="Total Tickets Listed")
        f_lbl.font = Font(name=FONT_FAMILY, size=9.5, bold=True, color=NAVY)
        f_lbl.alignment = Alignment(horizontal="right", vertical="center")
        for col in range(1, 9):
            c = ws.cell(row=footer_row, column=col)
            c.fill = PatternFill("solid", fgColor=BANNER_SUB_BG)
            c.border = _CELL_BORDER

        f_val = ws.cell(row=footer_row, column=9, value=f"=COUNTA(A8:A{last_data_row})")
        f_val.font = Font(name=FONT_FAMILY, size=10, bold=True, color=BANNER_SUB_FG)
        f_val.alignment = Alignment(horizontal="center", vertical="center")
        f_val.fill = PatternFill("solid", fgColor=BANNER_SUB_BG)
        f_val.border = _CELL_BORDER
    else:
        ws.merge_cells("A8:I8")
        empty = ws["A8"]
        empty.value = "No tickets match the selected filters."
        empty.font = Font(name=FONT_FAMILY, size=10, italic=True, color=MUTED_TEXT)
        empty.alignment = Alignment(horizontal="center", vertical="center")
        empty.border = _CELL_BORDER
        ws.row_dimensions[8].height = 30

    ws.auto_filter.ref = f"A7:I{last_data_row}"
    ws.freeze_panes = "A8"

    # Sheet 2: Executive Summary Breakdown + Native Excel Bar Chart
    summary = wb.create_sheet("Summary")
    summary.views.sheetView[0].showGridLines = False
    summary.column_dimensions["A"].width = 22
    summary.column_dimensions["B"].width = 12
    summary.column_dimensions["C"].width = 12
    summary.column_dimensions["D"].width = 4
    summary.column_dimensions["E"].width = 22
    summary.column_dimensions["F"].width = 12
    summary.column_dimensions["G"].width = 12

    summary.merge_cells("A1:G1")
    st = summary["A1"]
    st.value = "SmartSupport AI — Executive Summary"
    st.font = Font(name=FONT_FAMILY, size=15, bold=True, color="FFFFFF")
    st.fill = PatternFill("solid", fgColor=NAVY)
    st.alignment = Alignment(horizontal="left", vertical="center", indent=1)
    summary.row_dimensions[1].height = 34
    summary.row_dimensions[2].height = 12

    total_tickets = len(tickets)

    def write_summary_table(start_row: int, start_col: int, title: str, rows_data: list[tuple[str, int]]) -> int:
        c_title = summary.cell(row=start_row, column=start_col, value=title)
        summary.merge_cells(
            start_row=start_row,
            start_column=start_col,
            end_row=start_row,
            end_column=start_col + 2,
        )
        c_title.font = Font(name=FONT_FAMILY, size=10.5, bold=True, color="FFFFFF")
        c_title.fill = PatternFill("solid", fgColor=HEADER_BG)
        c_title.alignment = Alignment(horizontal="left", vertical="center", indent=1)
        summary.row_dimensions[start_row].height = 24

        hdr_row = start_row + 1
        for offset, h_text in enumerate(("Label", "Count", "Share")):
            hc = summary.cell(row=hdr_row, column=start_col + offset, value=h_text)
            hc.font = Font(name=FONT_FAMILY, size=9, bold=True, color=BANNER_SUB_FG)
            hc.fill = PatternFill("solid", fgColor=BANNER_SUB_BG)
            hc.alignment = Alignment(horizontal="left" if offset == 0 else "center", vertical="center")
            hc.border = _CELL_BORDER
        summary.row_dimensions[hdr_row].height = 21

        for idx, (label, cnt) in enumerate(rows_data):
            rr = hdr_row + 1 + idx
            bg = PatternFill("solid", fgColor=ZEBRA_BG if idx % 2 == 1 else "FFFFFF")
            lbl_c = summary.cell(row=rr, column=start_col, value=label)
            lbl_c.font = Font(name=FONT_FAMILY, size=9.5, color=NAVY)
            lbl_c.fill = bg
            lbl_c.alignment = Alignment(horizontal="left", vertical="center")
            lbl_c.border = _CELL_BORDER

            cnt_c = summary.cell(row=rr, column=start_col + 1, value=cnt)
            cnt_c.font = Font(name=FONT_FAMILY, size=9.5, bold=True, color=NAVY)
            cnt_c.fill = bg
            cnt_c.alignment = Alignment(horizontal="center", vertical="center")
            cnt_c.border = _CELL_BORDER

            share = (cnt / total_tickets) if total_tickets else 0.0
            pct_c = summary.cell(row=rr, column=start_col + 2, value=share)
            pct_c.number_format = "0.0%"
            pct_c.font = Font(name=FONT_FAMILY, size=9, color=MUTED_TEXT)
            pct_c.fill = bg
            pct_c.alignment = Alignment(horizontal="center", vertical="center")
            pct_c.border = _CELL_BORDER
            summary.row_dimensions[rr].height = 20

        return hdr_row + len(rows_data)

    status_counts = Counter(t.status for t in tickets)
    status_rows = [(lbl, status_counts.get(k, 0)) for k, (_, _, lbl) in STATUS_STYLES.items()]
    write_summary_table(3, 1, "Tickets by Status", status_rows)

    prio_counts = Counter(t.priority for t in tickets)
    prio_rows = [(lbl, prio_counts.get(k, 0)) for k, (_, _, lbl) in PRIORITY_STYLES.items()]
    prio_end = write_summary_table(3, 5, "Tickets by Priority", prio_rows)

    cat_counts = Counter((t.category or "General").title() for t in tickets)
    cat_rows = sorted(cat_counts.items(), key=lambda x: (-x[1], x[0])) or [("None", 0)]
    write_summary_table(10, 1, "Tickets by Category", cat_rows)

    # Native Excel Bar Chart for Priority Breakdown
    chart = BarChart()
    chart.type = "col"
    chart.style = 10
    chart.title = "Tickets by Priority"
    chart.y_axis.title = "Tickets"
    chart.y_axis.majorUnit = 1
    data_ref = Reference(summary, min_col=6, min_row=4, max_row=prio_end)
    cats_ref = Reference(summary, min_col=5, min_row=5, max_row=prio_end)
    chart.add_data(data_ref, titles_from_data=True)
    chart.set_categories(cats_ref)
    chart.legend = None
    chart.width = 14
    chart.height = 8.5
    summary.add_chart(chart, "E10")

    buffer = BytesIO()
    wb.save(buffer)
    return buffer.getvalue()
