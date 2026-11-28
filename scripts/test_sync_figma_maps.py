import unittest
import xml.etree.ElementTree as ET
from sync_figma_maps import clean_svg, parse_svg, SyncError, NS

def frame(id_, children):
    return {"id":id_,"type":"FRAME","children":children,
            "absoluteBoundingBox":{"x":0,"y":0,"width":100,"height":100}}
def badge(id_):
    return {"id":id_,"type":"TEXT","characters":"G"}

class SvgTests(unittest.TestCase):
    def test_only_approved_badge_removed(self):
        source=frame("12:2",[{"id":"12:5","type":"RECTANGLE"},badge("12:6")])
        raw=b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect data-node-id="12:5"/><g data-node-id="12:6"><text>G</text></g><text data-node-id="12:40">GitHub</text></svg>'
        value=clean_svg(raw,"basic",source,{"w":100,"h":100})
        self.assertNotIn("12:5",value)
        self.assertNotIn("12:6",value)
        self.assertIn("GitHub",value)
    def test_detail_footer_and_badge(self):
        source=frame("6:2",[badge(i) for i in ("6:7","6:8","6:9")])
        raw='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect data-node-id="6:7"/><text data-node-id="6:8">E</text><text data-node-id="6:9">CONCEPT</text><text>K-MOVE • E / DETAILED FLOW</text></svg>'.encode()
        value=clean_svg(raw,"detail",source,{"w":100,"h":100})
        self.assertNotIn("E / DETAILED FLOW",value)
        self.assertNotIn("CONCEPT",value)
    def test_missing_badge_id_fails_closed(self):
        with self.assertRaises(SyncError):
            clean_svg(b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text>G</text></svg>',"basic",frame("12:2",[badge("12:6")]),{"w":100,"h":100})
    def test_reject_dangerous_content(self):
        for payload in ['<script/>','<foreignObject/>','<image href="https://example.com/a"/>','<g onclick="x"/>','<rect fill="url(https://example.com/a)"/>']:
            with self.subTest(payload=payload),self.assertRaises(SyncError):
                parse_svg(('<svg xmlns="'+NS+'">'+payload+'</svg>').encode())
    def test_reject_dimension_mismatch(self):
        with self.assertRaises(SyncError):
            clean_svg(b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 99 100"/>',"basic",frame("12:2",[]),{"w":200,"h":100})
if __name__=="__main__":
    unittest.main()
