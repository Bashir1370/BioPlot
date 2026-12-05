import copy
import json
import unittest
from build_blog import SOURCE, picture, card, validate, article_images, section_figure

class BlogImageVariantTests(unittest.TestCase):
    def test_legacy_and_responsive_images(self):
        manifest=json.loads(SOURCE.read_text())
        validate(manifest)
        a=manifest["articles"][0]
        self.assertIn('src="'+a["image"]+'"',picture(a,"fa"))
        a["imageSize"]={"width":1600,"height":1000}
        a["thumbnail"]={"image":"/api/supabase/storage/v1/object/public/public-assets/blog/example-thumb.webp","width":800,"height":500}
        validate(manifest)
        self.assertIn('src="'+a["thumbnail"]["image"]+'"',card(a,"fa",True))
        self.assertIn('loading="eager"',card(a,"fa",True))
        self.assertIn('loading="lazy"',card(a,"fa"))
        self.assertIn('srcset=',picture(a,"fa",True))
        self.assertIn('width="1600" height="1000"',picture(a,"fa",True))
        self.assertIn('fetchpriority="high"',picture(a,"fa",True))
        self.assertIn(a["thumbnail"]["image"],article_images(a))
        bad=copy.deepcopy(manifest)
        bad["articles"][0]["thumbnail"]["image"]="https://example.com/image.webp"
        with self.assertRaises(ValueError):validate(bad)
        bad=copy.deepcopy(manifest)
        bad["articles"][0]["thumbnail"]["width"]=900
        with self.assertRaises(ValueError):validate(bad)
        self.assertIn('width="800" height="500"',section_figure({"image":a["image"],"alt":"A","caption":"B","size":{"width":800,"height":500}}))

if __name__=="__main__":unittest.main()
