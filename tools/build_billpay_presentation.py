"""Build an editable BillPay project presentation without third-party packages."""
from __future__ import annotations

from html import escape
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

OUT = Path(__file__).resolve().parents[1] / "docs" / "BillPay_Project_Presentation.pptx"
EMU = 914400
W, H = 13.333, 7.5
NAVY, DARK, TILE = "0B1020", "12192B", "1C2435"
PURPLE, BLUE, ORANGE = "5141E5", "69A0FF", "FFA41B"
WHITE, TEXT, MUTED = "FFFFFF", "EEF2FA", "AAB5C9"
GREEN, RED, LINE = "43C79A", "FF777D", "303B50"
slides: list[str] = []


def x(v: float) -> int:
    return round(v * EMU)


def shape_id() -> int:
    return len(current_shapes) + 2


def rect(left: float, top: float, width: float, height: float, fill: str,
         radius: bool = True, line: str | None = None) -> None:
    sid = shape_id()
    preset = "roundRect" if radius else "rect"
    stroke = f'<a:ln w="9525"><a:solidFill><a:srgbClr val="{line}"/></a:solidFill></a:ln>' if line else '<a:ln><a:noFill/></a:ln>'
    current_shapes.append(
        f'<p:sp><p:nvSpPr><p:cNvPr id="{sid}" name="Shape {sid}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>'
        f'<p:spPr><a:xfrm><a:off x="{x(left)}" y="{x(top)}"/><a:ext cx="{x(width)}" cy="{x(height)}"/></a:xfrm>'
        f'<a:prstGeom prst="{preset}"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="{fill}"/></a:solidFill>{stroke}</p:spPr></p:sp>'
    )


def text(left: float, top: float, width: float, height: float, value: str,
         size: int = 16, color: str = TEXT, bold: bool = False,
         font: str = "Aptos", align: str = "l") -> None:
    sid = shape_id()
    paragraphs = []
    for line in value.split("\n"):
        paragraphs.append(
            f'<a:p><a:pPr algn="{align}"/><a:r><a:rPr lang="en-US" sz="{size * 100}" b="{1 if bold else 0}">'
            f'<a:solidFill><a:srgbClr val="{color}"/></a:solidFill><a:latin typeface="{font}"/>'
            f'</a:rPr><a:t xml:space="preserve">{escape(line)}</a:t></a:r><a:endParaRPr lang="en-US" sz="{size * 100}"/></a:p>'
        )
    current_shapes.append(
        f'<p:sp><p:nvSpPr><p:cNvPr id="{sid}" name="Text {sid}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>'
        f'<p:spPr><a:xfrm><a:off x="{x(left)}" y="{x(top)}"/><a:ext cx="{x(width)}" cy="{x(height)}"/></a:xfrm>'
        f'<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln><a:noFill/></a:ln></p:spPr>'
        f'<p:txBody><a:bodyPr wrap="square" lIns="0" tIns="0" rIns="0" bIns="0"><a:spAutoFit/></a:bodyPr><a:lstStyle/>{"".join(paragraphs)}</p:txBody></p:sp>'
    )


def card(left: float, top: float, width: float, height: float, title: str,
         body: str, accent: str = PURPLE, title_size: int = 18,
         body_size: int = 12) -> None:
    rect(left, top, width, height, TILE)
    rect(left + 0.22, top + 0.24, 0.08, height - 0.48, accent)
    text(left + 0.48, top + 0.25, width - 0.72, 0.4, title, title_size, WHITE, True)
    text(left + 0.48, top + 0.78, width - 0.78, height - 0.95, body, body_size, MUTED)


def new_slide(title: str | None = None, section: str = "BILLPAY  /  PROJECT OVERVIEW") -> None:
    global current_shapes
    current_shapes = []
    if title:
        text(0.7, 0.36, 8.0, 0.25, section, 9, BLUE, True)
        text(0.7, 0.78, 11.8, 0.62, title, 29, WHITE, True, "Aptos Display")
        rect(0.7, 1.52, 0.62, 0.055, PURPLE, False)


def finish() -> None:
    sid = shape_id()
    current_shapes.append(
        f'<p:sp><p:nvSpPr><p:cNvPr id="{sid}" name="Background"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>'
        f'<p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="{x(W)}" cy="{x(H)}"/></a:xfrm>'
        f'<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="{NAVY}"/></a:solidFill><a:ln><a:noFill/></a:ln></p:spPr></p:sp>'
    )
    tree = (
        '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>'
        '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>'
        + current_shapes[-1]
        + "".join(current_shapes[:-1])
    )
    slides.append(
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">'
        f'<p:cSld><p:spTree>{tree}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>'
    )


def footer(number: int, label: str = "BILLPAY  •  PERSONAL FINANCE") -> None:
    text(0.7, 7.12, 7.0, 0.18, label, 8, MUTED, True)
    text(12.0, 7.1, 0.62, 0.2, f"{number:02}", 9, BLUE, True, align="r")


# 1 — Cover
new_slide()
rect(8.35, 0.0, 4.98, H, DARK, False)
rect(9.05, 0.92, 3.55, 5.55, TILE)
rect(9.4, 1.28, 0.72, 0.72, PURPLE)
text(9.4, 1.33, 0.72, 0.62, "₹", 32, WHITE, True, align="ctr")
text(9.4, 2.25, 2.9, 0.48, "YOUR MONEY", 11, BLUE, True)
text(9.4, 2.83, 2.75, 1.1, "Bills. Plans.\nProgress.", 25, WHITE, True, "Aptos Display")
rect(9.4, 4.45, 2.7, 0.015, LINE, False)
text(9.4, 4.75, 2.8, 1.05, "A personal finance workspace\nfor everyday clarity.", 14, MUTED)
text(0.8, 0.95, 3.5, 0.3, "PROJECT PRESENTATION  /  2026", 10, BLUE, True)
text(0.8, 1.75, 7.0, 1.25, "BillPay", 58, WHITE, True, "Aptos Display")
text(0.85, 3.12, 6.9, 1.15, "Bring your bills into\nbetter focus.", 27, TEXT, True, "Aptos Display")
rect(0.85, 4.75, 0.7, 0.07, ORANGE, False)
text(0.85, 5.1, 6.4, 0.7, "A hackathon demo for bills, payments, subscriptions,\nsavings goals and account-aware financial insights.", 14, MUTED)
text(0.85, 6.55, 6.2, 0.25, "EXPO  •  FASTAPI  •  POSTGRESQL", 9, BLUE, True)
finish()

# 2 — Problem and promise
new_slide("Money admin is scattered. BillPay brings it together.", "01  /  THE OPPORTUNITY")
card(0.72, 1.92, 3.85, 2.0, "Dates are easy to miss", "Bills and renewals live in different places, making the month harder to plan.", BLUE)
card(4.74, 1.92, 3.85, 2.0, "Recurring spend adds up", "Subscriptions can quietly renew without a simple view of the regular commitment.", ORANGE)
card(8.76, 1.92, 3.85, 2.0, "Progress is hard to see", "Payment history and savings plans feel disconnected from daily financial decisions.", GREEN)
rect(0.72, 4.35, 11.9, 1.55, PURPLE)
text(1.05, 4.62, 10.9, 0.38, "THE BILLPAY PROMISE", 10, "DCD7FF", True)
text(1.05, 5.05, 10.9, 0.58, "One calm, private place to understand what is due and what comes next.", 22, WHITE, True, "Aptos Display")
footer(2); finish()

# 3 — Product experience
new_slide("A clear workspace for everyday financial routines.", "02  /  PRODUCT EXPERIENCE")
card(0.72, 1.9, 5.8, 1.78, "Bills & payments", "Track providers, amounts, due dates and payment status. Review transaction history in context.", BLUE)
card(6.77, 1.9, 5.8, 1.78, "Subscriptions", "See monthly and yearly recurring costs, upcoming renewals and possible duplicate services.", PURPLE)
card(0.72, 3.94, 5.8, 1.78, "Savings goals", "Set a target, record contributions and follow saved amounts and progress over time.", GREEN)
card(6.77, 3.94, 5.8, 1.78, "Dashboard & insights", "Start with a quick financial snapshot, then ask the read-only assistant about account data.", ORANGE)
text(0.75, 6.12, 11.8, 0.35, "Responsive Expo client  •  Web dashboard  •  Mobile bottom navigation", 12, MUTED, True)
footer(3); finish()

# 4 — User journey
new_slide("A simple path from sign-in to a clearer month.", "03  /  USER JOURNEY")
journey = [
    ("01", "Create an account", "Register or sign in with email and password."),
    ("02", "Add your details", "Record bills, subscriptions and savings goals."),
    ("03", "Review what is next", "Use the overview, due dates and renewal timelines."),
    ("04", "Take informed action", "Record payments, contributions and preferences."),
]
for i, (number, title, body) in enumerate(journey):
    left = 0.72 + i * 3.02
    rect(left, 2.05, 2.72, 3.35, TILE)
    text(left + 0.22, 2.3, 0.6, 0.38, number, 18, BLUE if i != 3 else ORANGE, True)
    rect(left + 0.22, 2.9, 0.42, 0.045, LINE, False)
    text(left + 0.22, 3.25, 2.25, 0.72, title, 18, WHITE, True, "Aptos Display")
    text(left + 0.22, 4.18, 2.25, 0.92, body, 12, MUTED)
    if i < len(journey) - 1:
        text(left + 2.77, 3.45, 0.25, 0.36, "›", 24, PURPLE, True)
text(0.75, 5.9, 11.5, 0.45, "Every screen uses the signed-in user's records and existing API integrations.", 13, TEXT)
footer(4); finish()

# 5 — Architecture
new_slide("One modular app. A practical, event-aware backend.", "04  /  TECHNICAL ARCHITECTURE")
rect(0.8, 2.08, 3.05, 1.12, PURPLE)
text(1.06, 2.28, 2.55, 0.3, "EXPO CLIENT", 12, WHITE, True)
text(1.06, 2.68, 2.55, 0.28, "React Native + Web", 10, "E4E0FF")
rect(5.1, 2.08, 3.05, 1.12, BLUE)
text(5.36, 2.28, 2.55, 0.3, "FASTAPI API / BFF", 12, NAVY, True)
text(5.36, 2.68, 2.55, 0.28, "Auth • Finance • AI • Alerts", 9, NAVY)
rect(9.37, 2.08, 3.05, 1.12, GREEN)
text(9.63, 2.28, 2.55, 0.3, "POSTGRESQL", 12, NAVY, True)
text(9.63, 2.68, 2.55, 0.28, "Users + finance records", 10, NAVY)
text(3.98, 2.39, 0.75, 0.36, "→", 23, WHITE, True, align="ctr")
text(8.26, 2.39, 0.75, 0.36, "→", 23, WHITE, True, align="ctr")
card(0.8, 4.05, 3.68, 1.48, "MongoDB", "Assistant conversation\nand activity records", BLUE, 16, 11)
card(4.82, 4.05, 3.68, 1.48, "Redis", "User-scoped dashboard\ncache with short TTL", PURPLE, 16, 11)
card(8.85, 4.05, 3.57, 1.48, "RabbitMQ", "Durable events, retries\nand dead-letter path", ORANGE, 16, 11)
text(0.82, 5.94, 11.6, 0.48, "Architecture is a modular monolith—not separately deployed microservices or MFEs.", 12, MUTED, True)
footer(5); finish()

# 6 — Data model
new_slide("A relational core keeps account data connected.", "05  /  DATA FOUNDATIONS")
rect(4.82, 1.98, 3.5, 0.86, PURPLE)
text(5.12, 2.22, 2.9, 0.3, "USER  •  account + Argon2 hash", 13, WHITE, True)
entities = [
    ("BILLS", "Provider • amount • due date\nrecurrence • paid status", BLUE),
    ("PAYMENTS", "Transaction • method • amount\nstatus • linked bill", ORANGE),
    ("SUBSCRIPTIONS", "Service • billing cycle\nrenewal date • active status", PURPLE),
    ("SAVINGS GOALS", "Target • saved amount\ndeadline • progress status", GREEN),
]
for i, (title, body, color) in enumerate(entities):
    left = 0.72 + i * 3.02
    rect(left, 4.0, 2.72, 1.72, TILE)
    rect(left + 0.22, 4.25, 0.1, 0.9, color)
    text(left + 0.47, 4.22, 2.0, 0.33, title, 12, WHITE, True)
    text(left + 0.47, 4.75, 2.0, 0.72, body, 10, MUTED)
    text(left + 1.08, 3.12, 0.45, 0.45, "↓", 22, MUTED, True, align="ctr")
text(0.75, 6.12, 11.8, 0.38, "Live local snapshot at audit: 13 users  •  54 bills  •  21 payments  •  52 subscriptions  •  41 goals", 11, TEXT, True)
footer(6); finish()

# 7 — AI
new_slide("An account-aware assistant, designed to stay read-only.", "06  /  FINANCIAL ASSISTANT")
rect(0.75, 1.92, 5.0, 4.2, TILE)
text(1.08, 2.25, 4.3, 0.3, "ASK ABOUT YOUR MONEY", 10, BLUE, True)
rect(1.08, 2.88, 4.25, 0.82, DARK, line=LINE)
text(1.3, 3.08, 3.8, 0.38, "What bills are coming up?", 13, TEXT)
rect(1.55, 4.02, 3.8, 1.38, "27314B")
text(1.82, 4.25, 3.2, 0.9, "I found your upcoming bills.\nHere are the next due dates…", 12, WHITE)
text(6.35, 2.05, 5.85, 0.5, "How it works", 21, WHITE, True, "Aptos Display")
card(6.35, 2.78, 5.9, 0.9, "Optional LLM provider", "OpenAI-compatible endpoint; local fallback available.", PURPLE, 14, 10)
card(6.35, 3.9, 5.9, 0.9, "Validated tools", "Allowlisted tools retrieve bills, subscriptions and goals.", BLUE, 14, 10)
card(6.35, 5.02, 5.9, 0.9, "User-scoped context", "Queries are constrained to the authenticated account.", GREEN, 14, 10)
text(0.78, 6.43, 11.6, 0.3, "The assistant offers information and recommendations; it cannot initiate payments or change records.", 10, MUTED)
footer(7); finish()

# 8 — Reminders and payments
new_slide("Timely reminders. Honest payment status.", "07  /  AUTOMATION & PAYMENTS")
card(0.75, 1.98, 5.75, 2.25, "Bill reminders", "Scheduled: 7, 3 and 1 day before; on the due date; and after overdue.\n\nPaid bills are skipped.", BLUE, 18, 12)
card(6.75, 1.98, 5.75, 2.25, "Subscription renewals", "Scheduled: 3 days before, 1 day before and on renewal.\n\nEmail explains service autopay is controlled by that service.", PURPLE, 18, 12)
rect(0.75, 4.62, 5.75, 1.23, TILE)
text(1.03, 4.86, 5.1, 0.28, "DELIVERY CHANNELS", 10, GREEN, True)
text(1.03, 5.25, 5.1, 0.38, "In-app alerts • SMTP email • Expo push", 13, WHITE, True)
rect(6.75, 4.62, 5.75, 1.23, TILE)
text(7.03, 4.86, 5.1, 0.28, "PAYMENT BOUNDARY", 10, ORANGE, True)
text(7.03, 5.25, 5.1, 0.38, "Manual/demo mode by default; no real transfer claimed.", 12, WHITE, True)
text(0.78, 6.12, 11.7, 0.38, "SMTP scheduling and device delivery still need end-to-end validation; Razorpay sandbox credentials are not configured.", 10, MUTED)
footer(8); finish()

# 9 — Security
new_slide("Privacy and safe defaults are built into the flow.", "08  /  SECURITY & TRUST")
security = [
    ("01", "Passwords", "Argon2 hashes are stored; plaintext is never displayed."),
    ("02", "Sessions", "JWT bearer authentication protects private API routes."),
    ("03", "Ownership", "Financial queries are scoped to the signed-in user."),
    ("04", "Assistant", "Input-validated, allowlisted tools are read-only."),
    ("05", "Notifications", "User-level preferences and deduplication protect delivery."),
    ("06", "Operations", "Secrets stay in local environment configuration; do not publish it."),
]
for i, (n, title, body) in enumerate(security):
    col, row = i % 3, i // 3
    card(0.72 + col * 4.03, 2.0 + row * 2.05, 3.78, 1.7, f"{n}  {title}", body, [BLUE, PURPLE, GREEN, ORANGE, BLUE, GREEN][i], 15, 10)
text(0.78, 6.4, 11.6, 0.32, "Security controls are implemented; this demo is not a production security certification.", 10, MUTED)
footer(9); finish()

# 10 — Evidence
new_slide("A working demo with measurable foundations.", "09  /  VERIFIED SNAPSHOT")
stats = [("13", "users"), ("54", "bills"), ("21", "payments"), ("52", "subscriptions"), ("41", "savings goals")]
for i, (value, label) in enumerate(stats):
    left = 0.72 + i * 2.42
    rect(left, 2.02, 2.15, 1.45, TILE)
    text(left + 0.18, 2.28, 1.8, 0.62, value, 31, WHITE, True, "Aptos Display", "ctr")
    text(left + 0.18, 3.0, 1.8, 0.24, label.upper(), 8, MUTED, True, align="ctr")
card(0.72, 3.92, 5.75, 1.57, "Backend quality", "28 backend tests passed in the project audit.\nHealth check confirmed all four data services connected.", GREEN, 16, 11)
card(6.77, 3.92, 5.75, 1.57, "Frontend delivery", "TypeScript check and Expo web export passed.\nResponsive web and native client share one UI codebase.", BLUE, 16, 11)
text(0.78, 5.9, 11.5, 0.55, "Snapshot and test figures are from the 13 Dec 2026 project audit; not every external delivery or payment flow was tested.", 10, MUTED)
footer(10); finish()

# 11 — Roadmap
new_slide("The next steps to move from demo toward dependable use.", "10  /  PRIORITIZED ROADMAP")
roadmap = [
    ("P0", "Validate payment provider", "Run a complete Razorpay sandbox checkout, webhook and reconciliation flow."),
    ("P1", "Exercise delivery end to end", "Verify scheduled email and physical-device push on test accounts."),
    ("P1", "Prove the mobile journey", "Test Android/iOS layouts, touch targets, forms and network recovery."),
    ("P1", "Expand frontend coverage", "Add browser tests for auth, payments, navigation, CRUD and errors."),
    ("P2", "Harden operations", "Production secrets, backups, alerting, deployment and rollback runbooks."),
    ("IF NEEDED", "Legacy adapter", "Only claim legacy integration after an adapter or real connection exists."),
]
for i, (level, title, body) in enumerate(roadmap):
    col, row = i % 2, i // 2
    left, top = 0.75 + col * 6.05, 1.9 + row * 1.48
    rect(left, top, 5.7, 1.18, TILE)
    text(left + 0.22, top + 0.18, 1.0, 0.25, level, 9, ORANGE if level == "P0" else BLUE, True)
    text(left + 1.15, top + 0.15, 4.25, 0.3, title, 13, WHITE, True)
    text(left + 1.15, top + 0.52, 4.3, 0.48, body, 9, MUTED)
footer(11); finish()

# 12 — API and data flows
new_slide("Domain APIs connect each screen to account-owned data.", "11  /  API & DATA FLOWS")
api_cards = [
    ("IDENTITY", "POST /auth/register\nPOST /auth/login\nGET /auth/me", BLUE),
    ("BILLS", "GET /bills/\nPOST /bills/\nGET /bills/{id}  •  PUT  •  DELETE", PURPLE),
    ("PAYMENTS", "POST /payments/\nGET /payments/history\nGET /payments/summary", ORANGE),
    ("RECURRING + GOALS", "GET /subscriptions/\nGET /savings-goals/\nPOST /savings-goals/{id}/contributions", GREEN),
    ("DASHBOARD", "GET /api/v1/dashboard\nAggregated account summary\nShort-lived user cache", BLUE),
    ("ALERTS + ASSISTANT", "GET /notifications\nPUT /notification-preferences\nPOST /ai/chat", PURPLE),
]
for i, (title, body, accent) in enumerate(api_cards):
    col, row = i % 3, i // 3
    card(0.72 + col * 4.03, 1.96 + row * 2.0, 3.78, 1.68, title, body, accent, 14, 10)
text(0.78, 6.18, 11.6, 0.32, "Protected endpoints use bearer authentication; the API derives the account scope from the signed-in user.", 10, MUTED)
footer(12); finish()

# 13 — Event processing
new_slide("Durable events make alerts and activity easier to extend.", "12  /  EVENT PROCESSING")
steps = [
    ("1", "API transaction", "Save financial change and an outbox event together."),
    ("2", "Outbox publisher", "Publish stable event IDs with confirmation and retries."),
    ("3", "RabbitMQ", "Durable queues route transient failures through retry and DLQ."),
    ("4", "Consumers", "Materialize notifications and Mongo activity idempotently."),
]
for i, (n, title, body) in enumerate(steps):
    left = 0.72 + i * 3.02
    rect(left, 2.08, 2.72, 2.28, TILE)
    text(left + 0.24, 2.32, 0.52, 0.42, n, 21, [BLUE, PURPLE, ORANGE, GREEN][i], True)
    text(left + 0.24, 2.93, 2.25, 0.46, title, 14, WHITE, True)
    text(left + 0.24, 3.48, 2.25, 0.65, body, 10, MUTED)
    if i < 3:
        text(left + 2.77, 2.92, 0.24, 0.38, "→", 19, BLUE, True, align="ctr")
card(0.72, 4.84, 5.82, 1.04, "Why it helps", "Stable IDs and deduplication help avoid duplicate activity on retries.", GREEN, 14, 10)
card(6.72, 4.84, 5.82, 1.04, "Verification boundary", "Outbox behavior is tested; live broker delivery still needs an end-to-end run.", ORANGE, 14, 10)
footer(13); finish()

# 14 — Demo flow
new_slide("A concise live demo tells the product story.", "13  /  HACKATHON DEMO WALKTHROUGH")
demo = [
    ("00:00", "Introduce BillPay", "Show the product landing page and explain the scattered-money-admin problem."),
    ("00:25", "Open the overview", "Highlight bill totals, upcoming payment amount, active plans and savings progress."),
    ("00:55", "Review a bill", "Open Bills, show provider, amount, status and due date; demonstrate the payment action as a demo flow."),
    ("01:30", "Show recurring costs + goals", "Compare renewal dates, then open a goal and add a contribution."),
    ("02:05", "Ask the assistant", "Ask about upcoming bills or subscriptions and explain account-scoped, read-only answers."),
    ("02:40", "Close with reminders", "Show preferences and describe reminder timing; identify email and push delivery as needing end-to-end verification."),
]
for i, (time, title, body) in enumerate(demo):
    row = i // 2
    col = i % 2
    left, top = 0.75 + col * 6.05, 1.88 + row * 1.5
    rect(left, top, 5.7, 1.2, TILE)
    text(left + 0.2, top + 0.2, 0.72, 0.28, time, 9, ORANGE, True)
    text(left + 1.0, top + 0.16, 4.4, 0.32, title, 13, WHITE, True)
    text(left + 1.0, top + 0.54, 4.35, 0.46, body, 9, MUTED)
footer(14); finish()

# 15 — Status and boundaries
new_slide("Strong demo foundation; keep claims tied to evidence.", "14  /  DELIVERY STATUS")
rect(0.78, 2.02, 3.45, 3.72, PURPLE)
text(1.08, 2.38, 2.85, 0.32, "AUDIT COVERAGE", 10, "E2DEFF", True)
text(1.08, 2.95, 2.8, 0.9, "65%", 46, WHITE, True, "Aptos Display")
text(1.08, 4.03, 2.8, 1.12, "26 of 40 requirements have verified implementation coverage.", 14, WHITE, True)
text(1.08, 5.3, 2.8, 0.3, "6 / 40 complete and tested", 10, "E2DEFF", True)
card(4.62, 2.02, 3.82, 1.55, "Verified", "28 backend tests passed in the audit; web typecheck/build passed; service health was confirmed.", GREEN, 15, 10)
card(8.62, 2.02, 3.82, 1.55, "Implemented, not fully exercised", "Frontend feature screens, reminder scheduler, email outbox and assistant connections exist in source.", BLUE, 15, 10)
card(4.62, 3.95, 3.82, 1.55, "Not production payment", "Razorpay test credentials and an end-to-end sandbox transaction are not configured.", ORANGE, 15, 10)
card(8.62, 3.95, 3.82, 1.55, "Known gaps", "No connected legacy adapter; frontend browser E2E and physical-device push checks remain.", RED, 15, 10)
text(0.82, 6.12, 11.6, 0.32, "Audit coverage is an implementation score—not a reliability, security or production-readiness certification.", 10, MUTED)
footer(15); finish()

# 16 — Closing
new_slide()
rect(8.65, 0, 4.683, H, DARK, False)
text(0.85, 0.78, 6.8, 0.32, "BILLPAY  /  A CLEARER MONEY ROUTINE", 10, BLUE, True)
text(0.85, 1.75, 7.1, 1.5, "Less scattered.\nMore in focus.", 38, WHITE, True, "Aptos Display")
text(0.9, 3.75, 6.4, 0.9, "A user-scoped finance workspace built to make\nbills, recurring costs and savings easier to follow.", 16, MUTED)
rect(0.9, 5.32, 0.76, 0.07, ORANGE, False)
text(0.9, 5.7, 5.6, 0.3, "BILLPAY  •  PROJECT DEMO", 10, BLUE, True)
rect(9.15, 1.05, 3.25, 4.95, TILE)
rect(9.55, 1.48, 0.7, 0.7, PURPLE)
text(9.55, 1.53, 0.7, 0.6, "₹", 31, WHITE, True, align="ctr")
text(9.55, 2.55, 2.5, 0.6, "BillPay", 31, WHITE, True, "Aptos Display")
text(9.57, 3.34, 2.45, 1.0, "Bills  •  Plans\nGoals  •  Insights", 16, MUTED, True)
text(9.57, 5.28, 2.45, 0.33, "THANK YOU", 10, GREEN, True)
finish()


def slide_xml_rels() -> str:
    return ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>'
            '</Relationships>')


def build() -> None:
    OUT.parent.mkdir(parents=True, exist_ok=True)
    pres_rels = ['<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>']
    slide_ids = []
    for i in range(len(slides)):
        rid = f"rId{i + 2}"
        pres_rels.append(f'<Relationship Id="{rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide{i + 1}.xml"/>')
        slide_ids.append(f'<p:sldId id="{256 + i}" r:id="{rid}"/>')
    types = ['<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
             '<Default Extension="xml" ContentType="application/xml"/>',
             '<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>',
             '<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>',
             '<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>',
             '<Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>']
    for i in range(len(slides)):
        types.append(f'<Override PartName="/ppt/slides/slide{i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>')
    empty_tree = '<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree>'
    with ZipFile(OUT, "w", ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' + ''.join(types) + '</Types>')
        z.writestr("_rels/.rels", '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/></Relationships>')
        z.writestr("ppt/presentation.xml", '<?xml version="1.0" encoding="UTF-8"?><p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>' + ''.join(slide_ids) + f'</p:sldIdLst><p:sldSz cx="{x(W)}" cy="{x(H)}" type="screen16x9"/><p:notesSz cx="{x(7.5)}" cy="{x(10)}"/></p:presentation>')
        z.writestr("ppt/_rels/presentation.xml.rels", '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + ''.join(pres_rels) + '</Relationships>')
        z.writestr("ppt/slideMasters/slideMaster1.xml", '<?xml version="1.0" encoding="UTF-8"?><p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">' + empty_tree + '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="1" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>')
        z.writestr("ppt/slideMasters/_rels/slideMaster1.xml.rels", '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/></Relationships>')
        z.writestr("ppt/slideLayouts/slideLayout1.xml", '<?xml version="1.0" encoding="UTF-8"?><p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank" preserve="1">' + empty_tree + '<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>')
        z.writestr("ppt/slideLayouts/_rels/slideLayout1.xml.rels", '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>')
        z.writestr("ppt/theme/theme1.xml", '<?xml version="1.0" encoding="UTF-8"?><a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="BillPay"><a:themeElements><a:clrScheme name="BillPay"><a:dk1><a:srgbClr val="0B1020"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="12192B"/></a:dk2><a:lt2><a:srgbClr val="EEF2FA"/></a:lt2><a:accent1><a:srgbClr val="5141E5"/></a:accent1><a:accent2><a:srgbClr val="69A0FF"/></a:accent2><a:accent3><a:srgbClr val="43C79A"/></a:accent3><a:accent4><a:srgbClr val="FFA41B"/></a:accent4><a:accent5><a:srgbClr val="FF777D"/></a:accent5><a:accent6><a:srgbClr val="AAB5C9"/></a:accent6><a:hlink><a:srgbClr val="69A0FF"/></a:hlink><a:folHlink><a:srgbClr val="AAB5C9"/></a:folHlink></a:clrScheme><a:fontScheme name="Aptos"><a:majorFont><a:latin typeface="Aptos Display"/></a:majorFont><a:minorFont><a:latin typeface="Aptos"/></a:minorFont></a:fontScheme><a:fmtScheme name="Simple"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="6350"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>')
        for i, slide_xml in enumerate(slides, 1):
            z.writestr(f"ppt/slides/slide{i}.xml", slide_xml)
            z.writestr(f"ppt/slides/_rels/slide{i}.xml.rels", slide_xml_rels())
    print(f"Created {OUT} ({len(slides)} slides, {OUT.stat().st_size:,} bytes)")


if __name__ == "__main__":
    build()
