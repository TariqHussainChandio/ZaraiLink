"""The application decision emails (A3b; SRDS §8, §9, §11).

SRDS §9 lists what the approval email must carry: the approval confirmation, the account information, the login
instruction, the ZaraiLink login destination and the relevant next steps. The rejection email carries the admin's
reason and how to send the application again, which is what the applicant's Application Status screen shows too.

`string.Template` with `safe_substitute` is enough for two fixed messages; every value from the database is escaped
for the HTML part, since a name or a reason is free text.

D21 (Plan C, C2): each message also has an Urdu version, chosen by the recipient's `profiles.preferred_language`.
An email answers no request, so the language is the one the person saved in the app, not an `Accept-Language`
header. Only our own wording is translated: the brand "ZaraiLink", the name, the address and the admin's reason are
inserted exactly as stored, and escaped for the HTML part the same way as in English.
"""

from dataclasses import dataclass
from html import escape
from string import Template

from app.common.language import Language

_ROLE_NAMES = {"dealer": "dealer", "expert": "agricultural expert"}

# What an approved account does first, by role (SRDS §8, §11): the dealer dashboard, the expert workspace.
_NEXT_STEPS = {
    "dealer": "Open your dealer dashboard to set up your store, list your products and start receiving orders.",
    "expert": "Open your expert workspace to complete your public profile and start answering consultation requests.",
}

_APPROVAL_TEXT = Template(
    """Dear $name,

Your ZaraiLink $role application has been approved.

Account
  Name: $name
  Email: $email
  Account type: $role_title

To start, sign in again: open the ZaraiLink app on your phone, sign out if you are still signed in, then sign in with
$email and your password. Signing in again turns on everything an approved $role can do.

Next steps: $next_steps

The ZaraiLink team
"""
)

_APPROVAL_HTML = Template(
    """<h2>Your application has been approved</h2>
<p>Dear $name,</p>
<p>Your ZaraiLink $role application has been approved.</p>
<table>
<tr><td>Name</td><td>$name</td></tr>
<tr><td>Email</td><td>$email</td></tr>
<tr><td>Account type</td><td>$role_title</td></tr>
</table>
<p><strong>To start, sign in again:</strong> open the ZaraiLink app on your phone, sign out if you are still signed
in, then sign in with $email and your password. Signing in again turns on everything an approved $role can do.</p>
<p><strong>Next steps:</strong> $next_steps</p>
<p>The ZaraiLink team</p>
"""
)

_REJECTION_TEXT = Template(
    """Dear $name,

Your ZaraiLink $role application was not approved this time.

Reason given by the reviewer:
$reason

You can correct your application and send it again: open the ZaraiLink app, sign in with $email, choose
"Update and resubmit" on the Application Status screen, make the changes and submit.

The ZaraiLink team
"""
)

_REJECTION_HTML = Template(
    """<h2>Your application was not approved</h2>
<p>Dear $name,</p>
<p>Your ZaraiLink $role application was not approved this time.</p>
<p><strong>Reason given by the reviewer:</strong></p>
<blockquote>$reason</blockquote>
<p>You can correct your application and send it again: open the ZaraiLink app, sign in with $email, choose
<em>Update and resubmit</em> on the Application Status screen, make the changes and submit.</p>
<p>The ZaraiLink team</p>
"""
)


# --- Urdu (D21) ---------------------------------------------------------------------------------------------------
# The role names and the button label match the app's Urdu strings (frontend/common/auth/i18n/ur.json), so the email
# names what the person sees on screen. The HTML root carries `dir="rtl"` and `lang="ur"`: mail clients then lay the
# message out right to left and pick an Urdu font, and `text-align: right` keeps clients that ignore `dir` legible.
# The address is wrapped in `dir="ltr"` so the bidi algorithm does not reorder its dots and `@` inside Urdu text.

_ROLE_NAMES_UR = {"dealer": "ڈیلر", "expert": "زرعی ماہر"}

_NEXT_STEPS_UR = {
    "dealer": (
        "اپنا اسٹور ترتیب دینے، اپنی مصنوعات شامل کرنے اور آرڈر وصول کرنا شروع کرنے کے لیے اپنا ڈیلر ڈیش بورڈ کھولیں۔"
    ),
    "expert": (
        "اپنا عوامی پروفائل مکمل کرنے اور مشاورت کی درخواستوں کے جواب دینا شروع کرنے کے لیے اپنا ماہر ورک اسپیس کھولیں۔"
    ),
}

_APPROVAL_TEXT_UR = Template(
    """محترم $name،

آپ کی ZaraiLink $role درخواست منظور ہو گئی ہے۔

اکاؤنٹ
  نام: $name
  ای میل: $email
  اکاؤنٹ کی قسم: $role_title

شروع کرنے کے لیے دوبارہ سائن اِن کریں: اپنے فون پر ZaraiLink ایپ کھولیں، اگر آپ پہلے سے سائن اِن ہیں تو سائن آؤٹ کریں، پھر
$email اور اپنے پاس ورڈ سے سائن اِن کریں۔ دوبارہ سائن اِن کرنے سے وہ سب سہولیات کھل جاتی ہیں جو ایک منظور شدہ $role
کے لیے ہیں۔

اگلے اقدامات: $next_steps

ZaraiLink ٹیم
"""
)

_APPROVAL_HTML_UR = Template(
    """<div dir="rtl" lang="ur" style="text-align: right;">
<h2>آپ کی درخواست منظور ہو گئی ہے</h2>
<p>محترم $name،</p>
<p>آپ کی ZaraiLink $role درخواست منظور ہو گئی ہے۔</p>
<table dir="rtl">
<tr><td>نام</td><td>$name</td></tr>
<tr><td>ای میل</td><td dir="ltr">$email</td></tr>
<tr><td>اکاؤنٹ کی قسم</td><td>$role_title</td></tr>
</table>
<p><strong>شروع کرنے کے لیے دوبارہ سائن اِن کریں:</strong> اپنے فون پر ZaraiLink ایپ کھولیں، اگر آپ پہلے سے سائن اِن
ہیں تو سائن آؤٹ کریں، پھر <span dir="ltr">$email</span> اور اپنے پاس ورڈ سے سائن اِن کریں۔ دوبارہ سائن اِن کرنے سے وہ سب
سہولیات کھل جاتی ہیں جو ایک منظور شدہ $role کے لیے ہیں۔</p>
<p><strong>اگلے اقدامات:</strong> $next_steps</p>
<p>ZaraiLink ٹیم</p>
</div>
"""
)

_REJECTION_TEXT_UR = Template(
    """محترم $name،

آپ کی ZaraiLink $role درخواست اس بار منظور نہیں ہو سکی۔

جائزہ لینے والے کی بتائی ہوئی وجہ:
$reason

آپ اپنی درخواست درست کر کے دوبارہ بھیج سکتے ہیں: ZaraiLink ایپ کھولیں، $email سے سائن اِن کریں، درخواست کی صورتِ حال
والی اسکرین پر "درست کر کے دوبارہ بھیجیں" چنیں، تبدیلیاں کریں اور جمع کرائیں۔

ZaraiLink ٹیم
"""
)

_REJECTION_HTML_UR = Template(
    """<div dir="rtl" lang="ur" style="text-align: right;">
<h2>آپ کی درخواست منظور نہیں ہو سکی</h2>
<p>محترم $name،</p>
<p>آپ کی ZaraiLink $role درخواست اس بار منظور نہیں ہو سکی۔</p>
<p><strong>جائزہ لینے والے کی بتائی ہوئی وجہ:</strong></p>
<blockquote dir="auto">$reason</blockquote>
<p>آپ اپنی درخواست درست کر کے دوبارہ بھیج سکتے ہیں: ZaraiLink ایپ کھولیں، <span dir="ltr">$email</span> سے سائن اِن کریں،
درخواست کی صورتِ حال والی اسکرین پر <em>درست کر کے دوبارہ بھیجیں</em> چنیں، تبدیلیاں کریں اور جمع کرائیں۔</p>
<p>ZaraiLink ٹیم</p>
</div>
"""
)


# A ready-to-send email: subject, plain text and HTML.
@dataclass(frozen=True)
class Email:
    subject: str
    text: str
    html: str


def application_decision(
    role: str, decision: str, full_name: str, email: str, reason: str | None, language: Language = "en"
) -> Email:
    """The email for one decision: `decision` is `approved` or `rejected`, `role` is `dealer` or `expert`, `language`
    the recipient's `preferred_language` (D21)."""
    if language == "ur":
        return _urdu_decision(role, decision, full_name, email, reason)
    role_name = _ROLE_NAMES.get(role, role)
    plain = {
        "name": full_name or "applicant",
        "email": email,
        "role": role_name,
        "role_title": role_name.capitalize(),
        "next_steps": _NEXT_STEPS.get(role, ""),
        "reason": reason or "",
    }
    safe = {key: escape(value) for key, value in plain.items()}
    if decision == "approved":
        return Email(
            subject=f"Your ZaraiLink {role_name} account is approved",
            text=_APPROVAL_TEXT.safe_substitute(plain),
            html=_APPROVAL_HTML.safe_substitute(safe),
        )
    return Email(
        subject=f"Your ZaraiLink {role_name} application needs changes",
        text=_REJECTION_TEXT.safe_substitute(plain),
        html=_REJECTION_HTML.safe_substitute(safe),
    )


def _urdu_decision(role: str, decision: str, full_name: str, email: str, reason: str | None) -> Email:
    """The Urdu version of `application_decision`. Urdu has no capital letters, so the role title is the role name."""
    role_name = _ROLE_NAMES_UR.get(role, role)
    plain = {
        "name": full_name or "درخواست گزار",
        "email": email,
        "role": role_name,
        "role_title": role_name,
        "next_steps": _NEXT_STEPS_UR.get(role, ""),
        "reason": reason or "",
    }
    safe = {key: escape(value) for key, value in plain.items()}
    if decision == "approved":
        return Email(
            subject=f"آپ کا ZaraiLink {role_name} اکاؤنٹ منظور ہو گیا ہے",
            text=_APPROVAL_TEXT_UR.safe_substitute(plain),
            html=_APPROVAL_HTML_UR.safe_substitute(safe),
        )
    return Email(
        subject=f"آپ کی ZaraiLink {role_name} درخواست میں تبدیلیاں درکار ہیں",
        text=_REJECTION_TEXT_UR.safe_substitute(plain),
        html=_REJECTION_HTML_UR.safe_substitute(safe),
    )
