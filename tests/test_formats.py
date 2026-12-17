import unittest

from cinema.fandango import showtime_formats


class FormatTests(unittest.TestCase):
    def test_certification_and_amenities_are_combined_without_duplicates(self):
        group = {
            "amenityString": "RPX, HDR By Barco, Reserved seating",
            "amenities": [{"name": "Infinity Vision"}, {"name": "RPX"}],
        }
        show = {"filmFormat": [{"filterName": "Infinity Vision"}]}
        self.assertEqual(
            showtime_formats("Premium Format", group, show),
            ["Infinity Vision", "RPX", "HDR by Barco"],
        )

    def test_imax_film_label_is_not_lost(self):
        group = {"amenityString": "IMAX® 70MM Film", "amenities": []}
        show = {"filmFormat": [{"filterName": "IMAX"}]}
        self.assertEqual(showtime_formats("Premium Format", group, show), ["IMAX 70mm"])
