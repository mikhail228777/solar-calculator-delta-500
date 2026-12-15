"""Reproduce the local housing comparison without storing any household addresses.

Pass a path to data/residential_chunks from the public map by N. Pavlov and G. Shitov.
https://github.com/keppimaaa/gis_lab_3-2_pavlov_shitov/tree/54f9901a13998b4ce28a92332044afebfe75068c
This is a geometry sample only. It cannot identify solar buyers or roof shape.
"""
import json
import math
import statistics
import sys
from pathlib import Path


def dimensions(ring):
    # Local tangent approximation in metres around Rostov-on-Don.
    points = [((x - 39.7) * 75690, (y - 47.2) * 111180) for x, y in ring]
    edges = list(zip(points, points[1:]))
    area = abs(sum(x * j - y * i for (x, y), (i, j) in edges)) / 2
    (x, y), (i, j) = max(edges, key=lambda pair: math.dist(*pair))
    a, b = x - i, y - j

    def extent(dx, dy):
        v = [xx * dx + yy * dy for xx, yy in points]
        return (max(v) - min(v)) / math.hypot(dx, dy)

    short, long = sorted((extent(a, b), extent(b, -a)))
    return area, short, long


def main(directory):
    seen = set()
    sample = []
    for path in directory.glob("*.js"):
        raw = path.read_text().split("=", 1)[1].strip().rstrip(";")
        for record in json.loads(raw)["features"]:
            geom = record["geometry"]
            key = json.dumps(geom, sort_keys=True)
            if geom["type"] != "Polygon" or key in seen:
                continue
            seen.add(key)
            area, short, long = dimensions(geom["coordinates"][0])
            if 150 < area <= 300:
                sample.append((short, long))
    print("Unique polygons", len(seen), "in size range", len(sample))
    print("Ratio below 1.5", sum(long < 1.5 * short for short, long in sample))
    print("Median sides, metres", [round(statistics.median(col), 2) for col in zip(*sample)])


if __name__ == "__main__":
    main(Path(sys.argv[1]))
