from pathlib import Path
from runpy import run_path
import unittest

lint_dir = Path(__file__).resolve().parents[2] / 'design-system' / 'verify' / 'lint'
violations = run_path(str(lint_dir / 'lint_numeric_input.py'))['violations']


class NumericKeyboardTests(unittest.TestCase):
    def test_requires_matching_keyboard(self):
        for tag in (
            '<input type=number>',
            '<input data-numeric type=text>',
            '<input pattern="[0-9]*">',
            '<input data-longitude type=text>',
            '<input type=number step=.25 inputmode=numeric>',
            "field.type = 'number'; other.inputMode = 'decimal';",
            "field.setAttribute('type', 'number'); field.inputMode = 'text';",
        ):
            with self.subTest(tag=tag):
                self.assertTrue(list(violations(tag)))

    def test_accepts_number_modes_and_unrelated_controls(self):
        for tag in (
            '<input type=number inputmode=numeric>',
            '<input type=number step=any inputmode=decimal>',
            '<input type=text placeholder="姓名">',
            '<input type=range value=1>',
            "field.type = 'number'; field.inputMode = 'decimal';",
        ):
            with self.subTest(tag=tag):
                self.assertFalse(list(violations(tag)))
