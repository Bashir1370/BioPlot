import copy
import json
import unittest
from prepare_blog_production import reviewed_article
from stage_blog_draft import SOURCE

class ProductionReviewTests(unittest.TestCase):
    def test_exact_reviewed_content_only(self):
        manifest = json.loads(SOURCE.read_text(encoding="utf-8"))
        article = manifest["articles"][0]
        self.assertEqual(reviewed_article(manifest, article["slug"], article), article)
        changed = copy.deepcopy(article)
        changed["image"] = "/images/services/different.webp"
        with self.assertRaisesRegex(ValueError, "differs"):
            reviewed_article(manifest, article["slug"], changed)
        with self.assertRaises(ValueError):
            reviewed_article(manifest, "missing-slug", article)

if __name__ == "__main__":
    unittest.main()
