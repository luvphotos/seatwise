"""Pure seat-map normalization and matching rules."""

NEIGHBOR_KEYS = ("leftNeighbor", "rightNeighbor")


def normalized_seat_layout(data):
    seats = data["seats"]
    background_svg = data.get("backgroundSvg")
    if background_svg:
        width = data["backgroundWidth"]
        height = data["backgroundHeight"]
        offset_x = data["mapOffsetX"]
        offset_y = data["mapOffsetY"]
    else:
        min_left = min(seat["x"] for seat in seats)
        min_top = min(seat["y"] for seat in seats)
        content_width = max(seat["x"] + seat["width"] for seat in seats) - min_left
        content_height = max(seat["y"] + seat["height"] for seat in seats) - min_top
        average_seat_size = max(
            sum(seat["width"] for seat in seats) / len(seats),
            sum(seat["height"] for seat in seats) / len(seats),
        )
        padding = max(
            average_seat_size * 1.75, min(content_width, content_height) * 0.035, 8
        )
        width = content_width + padding * 2
        height = content_height + padding * 2
        offset_x = padding - min_left
        offset_y = padding - min_top

    layout = {
        "width": width,
        "height": height,
        "seats": [
            {
                "id": seat["id"],
                "type": seat["type"],
                "status": seat["status"],
                "x": seat["x"] + offset_x,
                "y": seat["y"] + offset_y,
                "width": seat["width"],
                "height": seat["height"],
            }
            for seat in seats
        ],
    }
    if background_svg:
        layout["backgroundSvg"] = background_svg
    return layout


def neighbor_ids(seat):
    return {seat.get(key) for key in NEIGHBOR_KEYS}


def seats_touch(left, right, use_links):
    """Whether `right` sits directly to the right of `left` in the same row.

    Some seat maps number columns straight across an aisle; only their neighbor links show the gap.
    """
    if right["column"] != left["column"] + 1:
        return False
    if not use_links:
        return abs(right["x"] - left["x"]) <= 1.65 * max(left["width"], right["width"])
    return left["id"] in neighbor_ids(right) or right["id"] in neighbor_ids(left)


def adjacent_blocks(seats):
    """Return each uninterrupted run. Group size and zones can then change locally."""
    use_links = any(seat.get(key) for seat in seats for key in NEIGHBOR_KEYS)
    by_row = {}
    for seat in seats:
        if seat["status"] == "A":
            by_row.setdefault(seat["row"], []).append(seat)
    blocks = []
    for row in by_row.values():
        previous = None
        for seat in sorted(row, key=lambda item: item["column"]):
            if previous is None or not seats_touch(previous, seat, use_links):
                blocks.append([])
            blocks[-1].append(seat["id"])
            previous = seat
    return blocks
