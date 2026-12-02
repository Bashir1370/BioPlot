import ftplib
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import prepare_blog_only as fast
from prepare_blog_only import without_blog
from build_blog import ROOT, sitemap_entries
from deploy_ftps import eligible_path, release_files, changed_paths, load_state, save_state, hash_file, STATE_NAME

class FastBlogDeployTests(unittest.TestCase):
    def test_blog_scope_does_not_transfer_site_code_or_private_files(self):
        for p in ("blog/fa/new-guide/index.html","blog/en/index.html","blog/articles.json","sitemap.xml","robots.txt"):
            self.assertTrue(eligible_path(p,"blog"),p)
        for p in ("index.html","assets/x.js","services/fa/x/index.html","api/index.php",".htaccess","blog/fa/../index.html","blog/fa/x.php","blog/fa/.env","bioplot-deploy-state.json"):
            self.assertFalse(eligible_path(p,"blog"),p)
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            for p in ("blog/fa/index.html","blog/en/index.html","sitemap.xml","index.html","assets/foo.js"):
                file=root/p;file.parent.mkdir(parents=True,exist_ok=True);file.write_text(p)
            self.assertEqual(set(release_files(root,"blog")),{"blog/fa/index.html","blog/en/index.html","sitemap.xml"})
    def test_incremental_plan_and_forced_repair(self):
        old={"assets/a.js":"a","blog/fa/index.html":"b","sitemap.xml":"c"}
        new={"assets/a.js":"a","blog/fa/index.html":"d","sitemap.xml":"c"}
        self.assertEqual(changed_paths(new,old),["blog/fa/index.html"])
        self.assertEqual(changed_paths(new,new),[])
        self.assertEqual(changed_paths(new,old,True),["assets/a.js","blog/fa/index.html","sitemap.xml"])
        # A dirty ledger never skips a file even if a failed deployment is reverted.
        dirty={k:v for k,v in old.items() if k not in changed_paths(new,old)}
        self.assertEqual(changed_paths(old,dirty),["blog/fa/index.html"])
    def test_ledger_roundtrip_and_missing_state(self):
        class Fake:
            data={}
            def storbinary(self,command,stream):self.data[command[5:]]=stream.read()
            def rename(self,src,dst):self.data[dst]=self.data.pop(src)
            def retrbinary(self,command,callback):
                if command[5:] not in self.data:raise ftplib.error_perm("550 Missing")
                callback(self.data[command[5:]])
        ftp=Fake()
        self.assertEqual(load_state(ftp),{})
        state={"assets/a.js":"a"*64,"blog/fa/index.html":"b"*64}
        save_state(ftp,state)
        self.assertEqual(load_state(ftp),state)
        self.assertNotIn(STATE_NAME+".__uploading__",ftp.data)
    def test_preserve_non_blog_sitemap_exactly(self):
        source=(ROOT/"public/sitemap.xml").read_text()
        expanded=source.replace("</urlset>",sitemap_entries([])+"\n</urlset>")
        result=without_blog(expanded)
        self.assertNotIn("<loc>https://bioplot.ir/blog/",result)
        self.assertIn("<image:image>",result)
        self.assertEqual(result.replace("\n",""),source.replace("\n",""))
        self.assertEqual(without_blog(result),result)
        self.assertEqual(without_blog(result.replace("</urlset>",sitemap_entries([])+"\n</urlset>")),result)
        with self.assertRaises(Exception):without_blog("<html/>")

    def test_blog_only_generation_uses_target_chrome_and_keeps_staging_catalog(self):
        import build_blog
        import noindex_staging_blog
        from contextlib import ExitStack
        source=json.loads(build_blog.SOURCE.read_text())
        committed=json.loads(json.dumps(source))
        source["articles"][0]["fa"]["title"]="عنوان پیش‌نمایش آزمایشی"
        fixture='<html><head><link rel="stylesheet" href="/assets/installed-target.css"></head><body><div id="service-header-root"><header class="home-header"><nav><ul><li><a href="/blog/fa/">Blog</a></li></ul></nav></header></div><div id="service-footer-root"><footer class="home-footer"><nav><a href="/blog/fa/">Blog</a></nav></footer></div></body></html>'
        sitemap=(ROOT/"public/sitemap.xml").read_text()
        class Fake:
            def quit(self):pass
            def voidcmd(self,cmd):pass
            def size(self,name):return 100
        for target in ("staging","production"):
            with tempfile.TemporaryDirectory() as tmp, ExitStack() as stack:
                root=Path(tmp);dist=root/"dist";manifest=root/"source.json";catalog=root/"catalog.json"
                manifest.write_text(json.dumps(source));catalog.write_text(json.dumps(committed))
                for module in (fast,build_blog):
                    stack.enter_context(patch.object(module,"DIST",dist))
                    stack.enter_context(patch.object(module,"SOURCE",manifest))
                stack.enter_context(patch.object(noindex_staging_blog,"BLOG",dist/"blog"))
                stack.enter_context(patch.object(fast,"connect_ftp",return_value=Fake()))
                stack.enter_context(patch.object(fast,"require_env",return_value="test"))
                stack.enter_context(patch.object(fast,"remote_cd"))
                stack.enter_context(patch.object(fast,"fetch_target",side_effect=lambda ftp,dest,p:sitemap if p=="sitemap.xml" else fixture))
                argv=["prepare_blog_only.py","--target",target]
                if target=="staging":argv+=["--catalog",str(catalog)]
                stack.enter_context(patch.object(sys,"argv",argv))
                fast.main()
                slug=source["articles"][0]["slug"]
                html=(dist/"blog/fa"/slug/"index.html").read_text()
                self.assertIn("عنوان پیش‌نمایش آزمایشی",html)
                self.assertIn("/assets/installed-target.css",html)
                self.assertEqual('content="noindex,nofollow"' in html,target=="staging")
                self.assertFalse((dist/"services").exists())
                self.assertFalse((dist/"assets").exists())
                self.assertFalse((dist/"index.html").exists())
                self.assertEqual((dist/"robots.txt").exists(),target=="staging")
                expected=committed if target=="staging" else source
                self.assertEqual(json.loads((dist/"blog/articles.json").read_text()),expected)

if __name__=="__main__":unittest.main()
