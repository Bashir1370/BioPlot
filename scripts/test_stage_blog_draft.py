"""Offline tests for editorial Staging overlay. Never calls Supabase."""
import copy
import json
import sys
import unittest
from pathlib import Path
from unittest.mock import patch
from io import BytesIO

sys.path.insert(0, str(Path(__file__).resolve().parent))
from stage_blog_draft import check_inputs, overlay_article, fetch_draft, SOURCE


class StagingDraftTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.manifest = json.loads(SOURCE.read_text(encoding="utf-8"))

    def test_validate_slug_and_revision(self):
        self.assertEqual(check_inputs("graphical-abstract-guide","14"), 14)
        for bad in ("../secrets", "Bad-Slug", "a/b", "valid;echo 1"):
            with self.assertRaises(ValueError):
                check_inputs(bad, "1")
        for bad in ("0", "-2", "1.1", "abc", "1234567890"):
            with self.assertRaises(ValueError):
                check_inputs("graphical-abstract-guide", bad)

    def test_existing_article_overlay_replaces_exactly_one(self):
        original=copy.deepcopy(self.manifest)
        article=copy.deepcopy(original["articles"][0])
        article["fa"]["title"]="متن پیش‌نمایش آزمایشی"
        updated=overlay_article(original,article)
        self.assertEqual(len(updated["articles"]),len(original["articles"]))
        self.assertEqual(updated["articles"][0]["fa"]["title"],"متن پیش‌نمایش آزمایشی")
        self.assertNotEqual(original["articles"][0]["fa"]["title"],"متن پیش‌نمایش آزمایشی")

    def test_new_article_adds_both_languages(self):
        article=copy.deepcopy(self.manifest["articles"][0])
        article["slug"]="new-article-preview-only"
        updated=overlay_article(self.manifest,article)
        self.assertEqual(len(updated["articles"]),len(self.manifest["articles"])+1)
        self.assertEqual(updated["articles"][-1]["slug"],article["slug"])

    def test_malformed_content_fails_before_writing(self):
        article=copy.deepcopy(self.manifest["articles"][0])
        article["fa"]["sections"]=[]
        with self.assertRaises(ValueError):
            overlay_article(self.manifest,article)
        article=copy.deepcopy(self.manifest["articles"][0])
        article["image"]="https://evil.example/track.png"
        with self.assertRaises(ValueError):
            overlay_article(self.manifest,article)

    def test_revision_conflicts_fail_closed(self):
        item=copy.deepcopy(self.manifest["articles"][0])
        record=[{"slug":item["slug"],"revision":10,"content":item}]
        fake=BytesIO(json.dumps(record).encode("utf-8"))
        with patch("stage_blog_draft.urllib.request.urlopen",return_value=fake):
            with self.assertRaisesRegex(ValueError,"changed"):
                fetch_draft(item["slug"],9,"https://example.supabase.co","server-key-test-only")


    def test_new_secret_key_uses_apikey_without_legacy_authorization(self):
        item=copy.deepcopy(self.manifest["articles"][0])
        row=[{"slug":item["slug"],"revision":1,"content":item}]
        seen={}
        def fake_urlopen(request, timeout):
            seen["request"]=request
            return BytesIO(json.dumps(row).encode("utf-8"))
        with patch("stage_blog_draft.urllib.request.urlopen",side_effect=fake_urlopen):
            found=fetch_draft(item["slug"],1,"https://example.supabase.co","sb_secret_test_key")
        self.assertEqual(found["slug"],item["slug"])
        self.assertEqual(seen["request"].get_header("Apikey"),"sb_secret_test_key")
        self.assertIsNone(seen["request"].get_header("Authorization"))


if __name__ == "__main__":
    unittest.main()
