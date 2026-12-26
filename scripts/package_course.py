"""Собрать три выдачи «Диплом» на Python 3.10+ и Node.js 24 без Git и сети."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
import tempfile
from zipfile import ZipFile, ZIP_DEFLATED, ZipInfo

ROOT = Path(__file__).resolve().parent.parent


def node(*args):
    return subprocess.check_output(["node", *args], cwd=ROOT)


def source(name):
    return (ROOT / name).read_text(encoding="utf-8")


def excerpt(name, start, end=None):
    text = source(name)
    begin = text.index(start)
    stop = text.index(end, begin + len(start)) if end else len(text)
    return text[begin:stop].replace(' {#manager style="break-before: page"}', '').replace(' {style="break-before: page"}', '').strip() + "\n"


def plain(text):
    return re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", text)


def first_two():
    graduation = plain(excerpt("labs/graduation/README.md", "### Правила проверки", "### Ещё два варианта"))
    graduation = graduation.replace(" Ключ `oracle.ts` используется только для независимой проверки.", "")
    graduation += "\n" + excerpt("labs/graduation/README.md", "## Если совпали две причины")
    generations = plain(excerpt("labs/generations/README.md", "Сохраните свою `solve`", "```sh"))
    defence = plain(excerpt("labs/defence/README.md", "Реализуйте `project(packet, previous)`", "### Проверка на новом входе"))
    contract = defence[defence.index("1. **Доступ.**"):]
    manager = "chapters/40-defence.md"
    practice = "\n".join(excerpt(name, title, "Сохраните решение.") for name, title in (
        ("chapters/08-answer.md", "## Что произошло с бонусами?"),
        ("chapters/10-eval-search.md", "## Два одинаковых результата поиска")))
    start = {
        "START.md": source("START.md"),
        "MANAGER.md": excerpt(manager, "## Смена М17. Защита", "## Смена М17. Что"),
        "acceptance.md": plain(source("templates/acceptance.md").replace(
            "[Задание и команды](../labs/generations/README.md)", "")),
        "practice.md": practice,
        "models.txt": node("labs/generations/run.ts", "list"),
        "packet.json": node("labs/defence/run.ts", "show", "15362"),
        "contract.md": "# Условия пункта выдачи\n\nВеличина noteText равна «Со дня уведомления о готовности, этот день входит в срок.»\n\n" + contract,
        "policy.ts": source("labs/graduation/policy.ts"),
        "pickup-regulation-scan.pdf": (ROOT / "data/pdf/pickup-regulation-scan.pdf").read_bytes(),
        "orders.json": node("labs/graduation/cases.ts"),
    }
    for mode in ("products", "citations", "index"):
        start[mode + ".json"] = node("labs/transfer/run.ts", mode, "--blind")
    code = {
        "CODE.md": source("templates/CODE.md").replace("@GRADUATION@", graduation)
                  .replace("@GENERATIONS@", generations).replace("@DEFENCE@", defence),
        "SHIFT.md": excerpt(manager, "## Смена М17. Что", "## Как принять смену"),
        "LEDGER.md": source("templates/LEDGER.md"),
        "package.json": '{"private":true,"type":"module"}\n',
        "orders.json": start["orders.json"], "packet.json": start["packet.json"],
    }
    for module, names in {
        "graduation": ("student", "inspect", "prompts", "cases", "policy"),
        "generations": ("student",),
        "defence": ("student",),
    }.items():
        for name in names:
            path = f"labs/{module}/{name}.ts"
            code[path] = source(path)
    # Не выдаём сценарии. При подготовке изменений они уже выбирают действующую строку.
    packet = source("labs/defence/packet.ts")
    types = packet[:packet.index("export function packet(")].rstrip() + "\n"
    if "export const noteText" not in types or "function " in types:
        raise ValueError("Для задания нужны только типы пакета и текст сноски")
    code["labs/defence/packet.ts"] = types
    # Заготовке нужны только вопрос и чтение известного листа. Не выдаём реализацию поиска и проверки.
    question = next(line for line in source("src/pdf-retrieval.ts").splitlines()
                    if line.startswith("export const PDF_QUESTION = "))
    code["src/pdf-retrieval.ts"] = question + "\n"
    sheet = json.loads(node("--input-type=module", "-e",
        "import { saved } from './labs/pages/read.ts'; console.log(JSON.stringify(saved().modes.find(m => m.mode === 3)))"))
    if not sheet["approved"]:
        raise ValueError("Сверьте скан с таблицей до выпуска")
    code["labs/pages/read.ts"] = "export function saved() { return " + json.dumps(
        {"modes": [sheet]}, ensure_ascii=False) + "; }\n"
    for path, value in [*start.items(), *code.items()]:
        if path.endswith(".md") and ("](" in value or "{{" in value or re.search("@[A-Z]+@", value)):
            raise ValueError("Проверьте ссылки и подстановки в " + path)
        if path.endswith(".json"):
            data = json.dumps(json.loads(value))
            if re.search(r'"(expected|status|canSend|passed|correct|selected|target)"\s*:', data):
                raise ValueError("Проверьте отсутствие ответов в " + path)
    for name in ('student','packet'):
        path = 'labs/defence/' + name + '.ts'
        code[path] = code[path].replace('README.md', '../../CODE.md').replace('в README.', 'в ../../CODE.md.')
    return start, code


def complete():
    # Явный состав воспроизводится также из распакованной лаборатории без .git.
    files = {}
    for name in source("scripts/course-files.txt").splitlines():
        path = ROOT / name
        if (not name or path.resolve() != path or not path.is_relative_to(ROOT)
                or not path.is_file() or name in files or path.name.startswith((".env", "local-"))):
            raise ValueError("Проверьте путь в составе лаборатории: " + name)
        files[name] = path.read_bytes()
    numbers = json.loads(source("build/numbers.json"))
    def resolve(match):
        value = numbers
        for part in match[1].split('.'):
            value = value[int(part)] if isinstance(value, list) else value[part]
        return str(value)
    key = "labs/paths/answers.md"
    files[key] = re.sub(r"\{\{([\w.]+)\}\}", resolve, source(key)).encode()
    if b"{{" in files[key]:
        raise ValueError(key)
    return files


def write_archive(folder, name, files):
    location = folder / (name + ".zip")
    with ZipFile(location, "w") as archive:
        for path, data in sorted(files.items()):
            info = ZipInfo(f"{name}/{path}", (2026, 12, 13, 0, 0, 0))
            archive.writestr(info, data, compress_type=ZIP_DEFLATED, compresslevel=9)
    with ZipFile(location) as archive:
        if archive.testzip() is not None:
            raise ValueError("Ошибка целостности " + name)
    print(location.name, len(files), hashlib.sha256(location.read_bytes()).hexdigest())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    out = parser.parse_args().output.resolve()
    if subprocess.check_output(["node", "-p", "process.versions.node.split('.')[0]"]).strip() != b"24":
        raise ValueError("Для выдачи нужна Node.js 24")
    start, code = first_two()
    full = complete()
    out.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=out) as temp:
        folder = Path(temp)
        for name, files in (("rag-start", start), ("rag-code", code), ("rag-manual-lab", full)):
            write_archive(folder, name, files)
        for path in folder.glob("*.zip"):
            path.replace(out / path.name)


if __name__ == "__main__":
    main()
