"""Public routes and deployment bases for the static site."""
from urllib.parse import urlsplit, urlunsplit

DEPLOYMENTS = {
    "github": "https://ialexrd.github.io/chistka74",
    "production": "https://chistka74.ru",
}


def public_path(reference, *, article=False):
    parts = urlsplit(reference)
    if parts.scheme or parts.netloc or not parts.path:
        return reference
    path = parts.path.strip("/")
    if path == "index.html":
        path = ""
    elif path.endswith("/index.html"):
        path = path.removesuffix("index.html")
    elif path.endswith(".html") and path != "404.html":
        slug = path.removesuffix(".html")
        path = ("stati/" if (article or slug.startswith("kak-")) and "/" not in slug else "") + slug + "/"
    elif path and "." not in path.rsplit("/", 1)[-1] and not path.startswith("assets/"):
        path += "/"
    return urlunsplit(("", "", "/" + path, parts.query, parts.fragment))


def output_file(reference):
    route = urlsplit(public_path(reference)).path
    return route.lstrip("/") + ("index.html" if route.endswith("/") else "")
