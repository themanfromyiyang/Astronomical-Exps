"""Check native keyboard hints in page markup, HTML templates and DOM builders."""
from html.parser import HTMLParser
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[3]
INPUT = re.compile(r"""<input(?=[\s/>])(?:[^>"']|"[^"]*"|'[^']*')*>""", re.I)
DOM_NUMBER = re.compile(
    r"""\b(?P<field>[\w$]+)\s*\.\s*(?:type\s*=\s*['"]number['"]|"""
    r"""setAttribute\(\s*['"]type['"]\s*,\s*['"]number['"]\s*\))[ \t]*;?"""
)
SKIP = {'vendor', 'references', 'resource-archives', 'artifacts', 'Export', 'baseline-scroll'}


class InputTag(HTMLParser):
    def handle_starttag(self, tag, attrs):
        self.attrs = dict(attrs)


def violations(source):
    for match in INPUT.finditer(source):
        parser = InputTag()
        parser.feed(match.group())
        attrs = parser.attrs
        kind = (attrs.get('type') or 'text').lower()
        mode = (attrs.get('inputmode') or '').lower()
        numeric_text = kind == 'text' and (
            'data-longitude' in attrs or 'data-numeric' in attrs or
            re.fullmatch(r'[+-]?\d+(?:\.\d+)?', attrs.get('value') or '') or
            attrs.get('pattern') in (r'\d*', r'\d+', '[0-9]*', '[0-9]+')
        )
        if kind != 'number' and not numeric_text:
            continue
        step = attrs.get('step') or '1'
        try:
            fractional = not float(step).is_integer()
        except ValueError:
            fractional = step.lower() == 'any'
        if mode not in ('numeric', 'decimal') or (fractional and mode != 'decimal'):
            yield match.start(), 'use inputmode="decimal"' if fractional else 'set inputmode="numeric" or "decimal"'

    for match in DOM_NUMBER.finditer(source):
        field = re.escape(match['field'])
        mode = r"""['"](?:numeric|decimal)['"]"""
        value = rf"""(?:{mode}|[^;?]+\?\s*{mode}\s*:\s*{mode})"""
        assignment = re.compile(
            rf"""\s*{field}\s*\.\s*(?:inputMode\s*=\s*{value}[ \t]*(?=;|\r?$)|"""
            rf"""setAttribute\(\s*['"]inputmode['"]\s*,\s*{mode}\s*\))""", re.M
        )
        if not assignment.match(source, match.end()):
            yield match.start(), 'declare the keyboard mode on the same input immediately after its number type'


def project_sources():
    for folder in ('experiments', 'shared', 'previews'):
        directory = ROOT / folder
        if not directory.is_dir():
            raise FileNotFoundError(f'Missing numeric input lint directory: {directory}')
        for path in directory.rglob('*'):
            if path.suffix.lower() not in {'.htm', '.html', '.js', '.mjs', '.cjs', '.ts'} or SKIP.intersection(path.parts):
                continue
            yield path


def main():
    errors = 0
    paths = (ROOT / file for file in sys.argv[1:]) if sys.argv[1:] else project_sources()
    for path in paths:
        source = path.read_text(encoding='utf-8-sig')
        for offset, message in violations(source):
            line = source.count('\n', 0, offset) + 1
            display = path.relative_to(ROOT) if path.is_relative_to(ROOT) else path
            print(f'{display}:{line}: {message}')
            errors += 1
    print(f'Numeric input keyboard lint: {errors} error(s).')
    return bool(errors)


if __name__ == '__main__':
    raise SystemExit(main())
