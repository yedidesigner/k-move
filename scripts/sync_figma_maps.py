"""Read-only Figma REST export for the two approved K-MOVE atlas frames.
No third-party Python dependencies; never send the Figma token to export URLs.
Only the three atlas snapshot files may be rewritten by this script.
"""
import hashlib
import json
import math
import os
from pathlib import Path
import re
import sys
import urllib.parse
import urllib.request
import urllib.error

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None
import xml.etree.ElementTree as ET
from datetime import datetime, timezone

FILE_KEY = "04jIsupw7lTp2beJOzmpks"
ROOTS = {"basic": "12:2", "detail": "6:2"}
MAP_DIR = Path("src/data/maps")
SVG_PATHS = {"basic": MAP_DIR / "g.svg", "detail": MAP_DIR / "e.svg"}
META_PATH = MAP_DIR / "lifecycle.json"
NAMES = ["기획", "설계", "기초 개발", "서비스·웹·모바일 연동", "소스 관리", "배포", "출시", "유지보수", "수익화"]
BODY_IDS = {
    "basic": ["12:46","12:55","12:64","12:86","12:103","12:110","12:116","12:123","12:128"],
    "detail": ["6:51","6:92","6:133","6:178","6:221","6:262","6:303","6:344"],
}
HEAD_IDS = {
    "basic": ["12:7","12:10","12:13",None,"12:16","12:19","12:22","12:25",None],
    "detail": ["6:23","6:27","6:31",None,"6:35","6:39","6:43","6:47"],
}
BADGE_IDS = {"basic": {"12:5", "12:6"}, "detail": {"6:7", "6:8", "6:9"}}
NS = "http://www.w3.org/2000/svg"
XLINK = "http://www.w3.org/1999/xlink"
ET.register_namespace("", NS)
ET.register_namespace("xlink", XLINK)
MAX_BYTES = 12 * 1024 * 1024

class SyncError(Exception):
    pass

def request_bytes(url, headers=None):
    if urllib.parse.urlsplit(url).scheme != "https":
        raise SyncError("Only HTTPS sources are allowed")
    req = urllib.request.Request(url, headers=headers or {})
    try:
        opener = urllib.request.build_opener(NoRedirect()) if headers else urllib.request.build_opener()
        with opener.open(req, timeout=45) as res:
            if urllib.parse.urlsplit(res.geturl()).scheme != "https":
                raise SyncError("Invalid redirect")
            data = res.read(MAX_BYTES + 1)
            if len(data) > MAX_BYTES:
                raise SyncError("Source exceeds safe size limit")
            return data
    except urllib.error.HTTPError as exc:
        raise SyncError(f"Figma request failed (HTTP {exc.code})") from None
    except urllib.error.URLError:
        raise SyncError("Figma request failed: network unavailable") from None

def api(path, query, token):
    url = "https://api.figma.com/v1/" + path + "?" + urllib.parse.urlencode(query)
    return json.loads(request_bytes(url, {"X-Figma-Token": token, "Accept": "application/json"}))

def fetch_roots(token):
    doc = api("files/" + FILE_KEY + "/nodes", {"ids": ",".join(ROOTS.values())}, token)
    if doc.get("err") or doc.get("editorType") not in (None, "figma"):
        raise SyncError("Unexpected Figma source")
    nodes = {}
    for kind, node_id in ROOTS.items():
        node = (doc.get("nodes", {}).get(node_id) or {}).get("document")
        if not node or node.get("id") != node_id or node.get("type") != "FRAME" or not visible(node):
            raise SyncError(f"Approved {kind} frame unavailable")
        nodes[kind] = node
    return doc, nodes

def visible(n):
    return n.get("visible", True) is not False and n.get("opacity", 1) > 0

def descendants(n):
    if not visible(n):
        return
    yield n
    for child in n.get("children", []):
        yield from descendants(child)

def texts(n):
    return [c["characters"] for c in descendants(n) if c.get("type") == "TEXT" and isinstance(c.get("characters"), str) and c["characters"].strip()]

def absolute(n):
    b = n.get("absoluteBoundingBox")
    if not b:
        raise SyncError("Missing bounding box for approved node " + str(n.get("id")))
    v = [float(b[k]) for k in ("x", "y", "width", "height")]
    if not all(math.isfinite(x) for x in v) or min(v[2:]) < 0:
        raise SyncError("Invalid geometry")
    return v

def round3(n):
    return round(n, 3)

def box(n, root):
    x,y,w,h = absolute(n)
    ox,oy,_,_ = absolute(root)
    return {"x":round3(x-ox),"y":round3(y-oy),"w":round3(w),"h":round3(h)}

def union(rects, root, pad=12):
    if not rects:
        raise SyncError("Empty focus region")
    _,_,rw,rh = absolute(root)
    x = max(0,min(r["x"] for r in rects)-pad)
    y = max(0,min(r["y"] for r in rects)-pad)
    r = min(rw,max(b["x"]+b["w"] for b in rects)+pad)
    b = min(rh,max(a["y"]+a["h"] for a in rects)+pad)
    if r <= x or b <= y:
        raise SyncError("Focus region outside map")
    return dict(zip(("x","y","w","h"),map(round3,(x,y,r-x,b-y))))

def select_child(root, node_id, expected=None):
    n = next((n for n in root.get("children",[]) if n.get("id")==node_id and visible(n)),None)
    if not n or (expected and n.get("type") != expected):
        raise SyncError("Missing or changed anchor " + node_id)
    return n

def region_metadata(kind, root):
    _,_,width,height = absolute(root)
    if width < 100 or height < 100 or width*height > 50_000_000:
        raise SyncError("Unexpected frame dimensions")
    if abs(root.get("rotation",0)) > .001:
        raise SyncError("Rotated root frame needs review")
    result = []
    for i, node_id in enumerate(BODY_IDS[kind]):
        n = select_child(root,node_id,"FRAME")
        bounds = box(n,root)
        data = {"title":NAMES[i],**bounds,"text":texts(n),"details":[]}
        if not data["text"] or min(bounds["w"],bounds["h"]) <= 0:
            raise SyncError("Empty stage " + NAMES[i])
        children = [c for c in n.get("children",[]) if visible(c)]
        if kind=="basic":
            focus = [box(c,root) for c in children]
        else:
            focus = [bounds]
            for c in children:
                if c.get("type")=="FRAME":
                    group_text = texts(c)
                    if not group_text:
                        raise SyncError("Empty detail group")
                    data["details"].append({"title":c.get("name","세부 개념"),**box(c,root),"text":group_text})
            if not data["details"]:
                raise SyncError("Missing detail sections")
            out = [box(c,root) for c in children if box(c,root)["y"]-bounds["y"]>=bounds["h"]*.8]
            if not out:
                raise SyncError("Missing output section")
            data["outputFocus"]=union(out,root,10)
        head = HEAD_IDS[kind][i]
        if head:
            hb=box(select_child(root,head),root)
            if kind=="detail":
                hb.update(x=bounds["x"],w=bounds["w"])
            focus.append(hb)
        data["focus"]=union(focus,root)
        result.append(data)
    if kind=="detail":
        root_children=[c for c in root.get("children",[]) if visible(c)]
        for title,start,end in [("AI 공통 기술","6:395","6:417"),("수익화","6:418","6:439")]:
            ids=[c.get("id") for c in root_children]
            if start not in ids or end not in ids or ids.index(start)>ids.index(end):
                raise SyncError("Missing or reordered section " + title)
            selected=root_children[ids.index(start):ids.index(end)+1]
            txt=[s for c in selected for s in texts(c)]
            if not txt:
                raise SyncError("Empty section " + title)
            focus=union([box(c,root) for c in selected],root)
            result.append({"title":title,**focus,"text":txt,"details":[],"focus":focus})
    if len(result)!=(9 if kind=="basic" else 10):
        raise SyncError("Invalid stage count")
    return {"w":round3(width),"h":round3(height),"regions":result}

def local(tag):
    return tag.rsplit("}",1)[-1]

def parse_svg(raw):
    if len(raw)>MAX_BYTES or re.search(rb"<!DOCTYPE|<!ENTITY|<\?xml-stylesheet",raw,re.I):
        raise SyncError("Unsafe SVG document")
    root=ET.fromstring(raw)
    if root.tag!="{"+NS+"}svg":
        raise SyncError("Invalid SVG root")
    for n in root.iter():
        if not isinstance(n.tag,str) or n.tag.startswith("{") and not n.tag.startswith("{"+NS+"}"):
            raise SyncError("Unexpected SVG namespace")
        if local(n.tag).lower() in {"script","foreignobject","iframe","object","embed","a","animate","animatetransform","set","style"}:
            raise SyncError("Unsafe SVG element")
        for k,v in n.attrib.items():
            lk=local(k).lower()
            if lk.startswith("on") or re.search(r"javascript:|@import|expression\s*\(",v,re.I):
                raise SyncError("Unsafe SVG attribute")
            if lk in {"href","src"} and not (v.startswith("#") or re.fullmatch(r"data:image/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=\s]+",v)):
                raise SyncError("External SVG reference")
            for target in re.findall(r"url\s*\(\s*([^)]*)\)",v,re.I):
                if not target.strip(" '\"").startswith("#"):
                    raise SyncError("External SVG style reference")
    return root

def validate_dimensions(root, meta):
    nums=root.get("viewBox","").replace(","," ").split()
    if len(nums)!=4:
        raise SyncError("Missing SVG viewBox")
    x,y,w,h=map(float,nums)
    if not all(math.isfinite(v) for v in (x,y,w,h)) or abs(x)>.1 or abs(y)>.1 or abs(w-meta["w"])>1 or abs(h-meta["h"])>1:
        raise SyncError("SVG dimensions disagree with the approved frame")

def flatten_text(n):
    return "".join(n.itertext()).strip()

def node_id(n):
    return n.get("data-node-id","").replace("-",":")

def remove_badges(root,kind,source):
    """Strip only the approved original presentation badge nodes by ID."""
    source_nodes={n.get("id"):n for n in descendants(source)}
    present=BADGE_IDS[kind] & source_nodes.keys()
    known={node_id(n) for n in root.iter()}
    # REST supports node IDs, but require every visible badge anchor to be mapped.
    if present-known:
        raise SyncError("Export did not identify all presentation badge nodes")
    def walk(parent):
        for n in list(parent):
            if node_id(n) in BADGE_IDS[kind]:
                parent.remove(n)
            else:
                walk(n)
    walk(root)
    if kind=="detail":
        for n in root.iter():
            if local(n.tag) in ("text","tspan") and n.text:
                n.text=re.sub(r"(\bK-MOVE\s*•\s*)E\s*/\s*DETAILED FLOW",r"\1DETAILED FLOW",n.text)
    for n in root.iter():
        if local(n.tag)=="text":
            val=flatten_text(n)
            if val in {"G","E","CONCEPT"} or re.search(r"\bE\s*/\s*DETAILED FLOW\b",val):
                raise SyncError("Version label remains visible")
    return root

def canonical(root):
    return ET.canonicalize(ET.tostring(root,encoding="unicode"),with_comments=False)

def clean_svg(raw,kind,source,meta):
    root=parse_svg(raw)
    validate_dimensions(root,meta)
    remove_badges(root,kind,source)
    rendered=ET.tostring(root,encoding="unicode",xml_declaration=False)
    validate_dimensions(parse_svg(rendered.encode()),meta)
    return rendered+"\n"

def digest_nodes(nodes):
    # Only the approved frame subtrees; no other Figma contents.
    return hashlib.sha256(json.dumps(nodes,sort_keys=True,ensure_ascii=False,separators=(",",":")).encode()).hexdigest()

def snapshot(token,old_meta):
    response,nodes=fetch_roots(token)
    fingerprint=digest_nodes(nodes)
    if old_meta.get("figmaSourceDigest")==fingerprint:
        return None
    meta={kind:region_metadata(kind,n) for kind,n in nodes.items()}
    query={"ids":",".join(ROOTS.values()),"format":"svg","svg_outline_text":"false",
           "svg_include_id":"false","svg_include_node_id":"true","contents_only":"true","use_absolute_bounds":"true"}
    if response.get("version"):
        query["version"]=response["version"]
    exports=api("images/"+FILE_KEY,query,token)
    if exports.get("err"):
        raise SyncError("Figma SVG render failed")
    svgs={}
    for kind,id_ in ROOTS.items():
        url=(exports.get("images") or {}).get(id_)
        if not isinstance(url,str):
            raise SyncError("Missing rendered map")
        svgs[kind]=clean_svg(request_bytes(url),kind,nodes[kind],meta[kind])
    # Reject racing edits even where the node endpoint does not return a version.
    _,after=fetch_roots(token)
    if digest_nodes(after)!=fingerprint:
        raise SyncError("The two source frames changed during export; retry on next run")
    same=all(canonical(parse_svg(SVG_PATHS[k].read_bytes()))==canonical(parse_svg(v.encode())) for k,v in svgs.items())
    same_meta=all(old_meta.get(k)==v for k,v in meta.items())
    if same and same_meta:
        return None
    meta["figmaSourceDigest"]=fingerprint
    meta["lastSyncedAt"]=datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00","Z")
    return svgs,meta

def main():
    token=os.environ.get("FIGMA_ACCESS_TOKEN")
    if not token:
        print("Figma read-only secret is not configured; no files changed.")
        return
    old=json.loads(META_PATH.read_text(encoding="utf-8"))
    updated=snapshot(token,old)
    if updated is None:
        print("Approved map frames are unchanged.")
        return
    svgs,meta=updated
    # All data is validated before touching the working tree. A failed workflow never pushes.
    for kind,svg in svgs.items():
        SVG_PATHS[kind].write_text(svg,encoding="utf-8")
    META_PATH.write_text(json.dumps(meta,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print("Validated the two map snapshots and navigation data.")

if __name__=="__main__":
    try:
        main()
    except (SyncError,ValueError,KeyError,TypeError,ET.ParseError,OSError) as e:
        # Do not leak signed asset URLs or tokens in errors.
        if isinstance(e,SyncError):
            print(str(e),file=sys.stderr)
        else:
            print("Snapshot validation failed: "+type(e).__name__,file=sys.stderr)
        sys.exit(1)
