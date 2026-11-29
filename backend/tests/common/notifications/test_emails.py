"""The application decision emails (app/common/notifications/emails.py): what SRDS §9 asks the approval email to carry,
and the reason in the rejection."""

from app.common.notifications.emails import application_decision


def test_the_approval_email_carries_every_item_srds_9_lists():
    message = application_decision("dealer", "approved", "Ali Khan", "ali@example.test", None)
    assert "approved" in message.subject
    # Approval confirmation, account information, login instruction, login destination, next steps.
    assert "has been approved" in message.text
    assert "Name: Ali Khan" in message.text
    assert "Email: ali@example.test" in message.text
    assert "Account type: Dealer" in message.text
    assert "sign in again" in message.text
    assert "open the ZaraiLink app" in message.text
    assert "Next steps:" in message.text
    assert "dealer dashboard" in message.text


def test_an_expert_is_pointed_at_the_expert_workspace():
    message = application_decision("expert", "approved", "Dr Sana", "sana@example.test", None)
    assert "agricultural expert" in message.subject
    assert "expert workspace" in message.text


def test_the_rejection_email_carries_the_reason_and_how_to_resubmit():
    message = application_decision("dealer", "rejected", "Ali Khan", "ali@example.test", "The licence has expired.")
    assert "needs changes" in message.subject
    assert "The licence has expired." in message.text
    assert "Update and resubmit" in message.text


def test_free_text_is_escaped_in_the_html_part():
    message = application_decision("dealer", "rejected", "<b>Ali</b>", "ali@example.test", "Bad <script>x</script>")
    assert "<script>" not in message.html
    assert "&lt;script&gt;" in message.html
    assert "<b>Ali</b>" in message.text  # plain text is shown as text, not markup


# --- D21: the Urdu version ------------------------------------------------------------------------------------------


def test_the_urdu_approval_email_is_in_urdu_and_right_to_left():
    message = application_decision("dealer", "approved", "Ali Khan", "ali@example.test", None, "ur")
    assert message.subject == "آپ کا ZaraiLink ڈیلر اکاؤنٹ منظور ہو گیا ہے"
    assert "منظور ہو گئی ہے" in message.text
    assert "نام: Ali Khan" in message.text
    assert "ای میل: ali@example.test" in message.text
    assert "اکاؤنٹ کی قسم: ڈیلر" in message.text
    assert "ڈیلر ڈیش بورڈ" in message.text
    assert message.html.startswith('<div dir="rtl" lang="ur" style="text-align: right;">')
    # No English wording leaks into the Urdu message; the brand stays as it is.
    for english in ("approved", "Dear", "Next steps", "sign in"):
        assert english not in message.text
        assert english not in message.html
    assert "ZaraiLink" in message.text


def test_the_urdu_expert_email_names_the_expert_workspace():
    message = application_decision("expert", "approved", "Dr Sana", "sana@example.test", None, "ur")
    assert message.subject == "آپ کا ZaraiLink زرعی ماہر اکاؤنٹ منظور ہو گیا ہے"
    assert "ماہر ورک اسپیس" in message.text


def test_the_urdu_rejection_email_carries_the_reason_untranslated():
    message = application_decision(
        "expert", "rejected", "Dr Sana", "sana@example.test", "The licence has expired.", "ur"
    )
    assert message.subject == "آپ کی ZaraiLink زرعی ماہر درخواست میں تبدیلیاں درکار ہیں"
    assert "The licence has expired." in message.text
    assert "The licence has expired." in message.html
    assert "درست کر کے دوبارہ بھیجیں" in message.text  # the app's Urdu button label
    assert 'dir="rtl"' in message.html
    assert 'lang="ur"' in message.html


def test_free_text_is_escaped_in_the_urdu_html_exactly_as_in_english():
    args = ("dealer", "rejected", "<b>Ali</b>", "a&b@example.test", "Bad <script>x</script>")
    urdu = application_decision(*args, "ur")
    english = application_decision(*args)
    assert "<script>" not in urdu.html
    for escaped in ("&lt;script&gt;", "&lt;b&gt;Ali&lt;/b&gt;", "a&amp;b@example.test"):
        assert escaped in urdu.html
        assert escaped in english.html
    assert "<b>Ali</b>" in urdu.text
    assert "Bad <script>x</script>" in urdu.text


def test_a_missing_name_falls_back_to_the_urdu_word_for_applicant():
    message = application_decision("dealer", "approved", "", "ali@example.test", None, "ur")
    assert "محترم درخواست گزار،" in message.text


def test_english_is_the_default_and_unchanged_by_the_language_parameter():
    default = application_decision("dealer", "approved", "Ali Khan", "ali@example.test", None)
    explicit = application_decision("dealer", "approved", "Ali Khan", "ali@example.test", None, "en")
    assert default == explicit
    assert default.subject == "Your ZaraiLink dealer account is approved"
    assert 'dir="rtl"' not in default.html
