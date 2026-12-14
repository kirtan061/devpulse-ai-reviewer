import unittest
from analyzer import analyze_code


class AnalyzerTests(unittest.TestCase):
    def test_flags_sql_injection_and_secret(self):
        sample = 'API_KEY = "sk_live_12345678"\nq = f"SELECT * FROM users WHERE id = {uid}"\n'
        result = analyze_code(sample, "python")
        self.assertEqual(result["summary"]["critical"], 2)
        self.assertLess(result["score"], 65)

    def test_clean_code_scores_high(self):
        sample = (
            "def add(a: int, b: int) -> int:\n"
            "    return a + b\n"
        )
        result = analyze_code(sample, "python")
        self.assertEqual(result["score"], 100)
        self.assertEqual(result["grade"], "A+")


if __name__ == "__main__":
    unittest.main()
