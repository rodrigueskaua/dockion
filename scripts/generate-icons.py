import re
import subprocess
from pathlib import Path

MEDIA = Path(__file__).resolve().parent.parent / "media"
MASTER = MEDIA / "brand" / "logo-dockion.svg"


def master_body():
    text = MASTER.read_text()
    inner = re.search(r"<svg[^>]*>(.*)</svg>", text, re.S).group(1)
    return inner


def render(svg_name, png_name, size):
    subprocess.run(
        ["rsvg-convert", "-w", str(size), "-h", str(size), str(MEDIA / svg_name), "-o", str(MEDIA / png_name)],
        check=True,
    )


def logo():
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">{master_body()}</svg>\n'


def app_icon():
    size = 824 / 0.9609
    offset = (1024 - size) / 2
    shadow = (
        '<defs><filter id="appShadow" x="-20%" y="-20%" width="140%" height="150%">'
        '<feDropShadow dx="0" dy="6" stdDeviation="12" flood-color="#0B1F4D" flood-opacity="0.12"/></filter></defs>'
    )
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">'
        f'{shadow}<g filter="url(#appShadow)"><svg x="{offset:.1f}" y="{offset:.1f}" width="{size:.1f}" height="{size:.1f}" viewBox="0 0 512 512">{master_body()}</svg></g></svg>\n'
    )


(MEDIA / "logo.svg").write_text(logo())
(MEDIA / "app-icon.svg").write_text(app_icon())
render("logo.svg", "icon.png", 256)
render("app-icon.svg", "app-icon.png", 1024)
