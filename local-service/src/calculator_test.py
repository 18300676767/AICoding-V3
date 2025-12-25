import unittest

from calculator import generate_expression

class TestCalculator(unittest.TestCase):
    def test_generate_expression(self):
        self.assertIsNotNone(generate_expression())