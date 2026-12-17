import json
import threading
import unittest
from unittest.mock import patch

import app
from cinema.fandango import upstream_cache
from cinema.seat_matching import adjacent_blocks


def row():
    return [
        {"id": f"A{i}", "column": i, "row": 1, "status": "A", "x": i * 10, "width": 10}
        for i in range(1, 5)
    ]


class SearchTests(unittest.TestCase):
    def test_consecutive_numbers_across_an_aisle(self):
        seats = row()
        seats[0]["rightNeighbor"] = "A2"
        seats[2]["rightNeighbor"] = "A4"
        self.assertEqual(adjacent_blocks(seats), [["A1", "A2"], ["A3", "A4"]])

    def test_gap_without_links_and_a_taken_seat(self):
        seats = row()
        seats[1]["status"] = "R"
        seats[3]["x"] = 60
        self.assertEqual(adjacent_blocks(seats), [["A1"], ["A3"], ["A4"]])

    def test_slow_first_show_does_not_delay_next_result(self):
        release = threading.Event()

        def read(key, refresh):
            if key == "slow":
                release.wait(2)
            return {"id": key}

        with patch.object(app, "read_map", read):
            events = app.stream(["slow", "quick"], False)
            try:
                self.assertEqual(json.loads(next(events))["id"], "quick")
            finally:
                release.set()
            self.assertEqual(json.loads(next(events))["id"], "slow")

    def test_refresh_is_scoped_to_one_screening(self):
        @upstream_cache(maxsize=5)
        def fetch(key):
            return object()

        a, b = fetch("A"), fetch("B")
        new = fetch.refresh("A")
        self.assertIsNot(a, new)
        self.assertIs(fetch("A"), new)
        self.assertIs(fetch("B"), b)
