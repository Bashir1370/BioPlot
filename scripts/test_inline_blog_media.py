import copy
import json
import unittest
from build_blog import SOURCE, article_body, article_images, inline_text, validate

class InlineMediaTest(unittest.TestCase):
    def test_safe_links_and_escaping(self):
        rendered=inline_text('See [SBGN](https://sbgn.github.io/specifications) <script> & [bad](javascript:alert)')
        self.assertIn('href="https://sbgn.github.io/specifications"',rendered)
        self.assertIn('&lt;script&gt;',rendered)
        self.assertNotIn('href="javascript:',rendered)
        self.assertNotIn('<a ',inline_text('[bad](https://example.com@evil.com)'))
        self.assertIn('&amp;',inline_text('[ref](https://example.com/?a=1&b=2)'))
    def test_sections_and_old_content(self):
        data=json.loads(SOURCE.read_text())
        validate(data)
        article=data["articles"][0]
        article["fa"]["sections"][0]["figures"]=[{"image":article["image"],"alt":"A to B","caption":"See [SBGN](https://sbgn.github.io/specifications)"}]
        validate(data)
        result=article_body(article,"fa",data["articles"])
        self.assertIn('alt="A to B"',result)
        self.assertIn('href="https://sbgn.github.io/specifications"',result)
        self.assertNotIn('blog-byline',result)
        self.assertIn(article["image"],article_images(article))
        for bad in ("javascript:alert(1)","https://example.com/tracking.png"):
            broken=copy.deepcopy(data);broken["articles"][0]["fa"]["sections"][0]["figures"][0]["image"]=bad
            with self.assertRaises(ValueError):validate(broken)
        article["fa"]["sections"][0]["figures"][0]["alt"]=""
        with self.assertRaises(ValueError):validate(data)

if __name__=="__main__":unittest.main()
