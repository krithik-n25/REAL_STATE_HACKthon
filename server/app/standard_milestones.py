"""The 6 construction milestones every project gets: used by seed.py and POST /api/projects."""

STANDARD_MILESTONES = [  # (name, percent_due), seq = position in this list
    ("Booking & agreement", 10),
    ("Foundation complete", 15),
    ("5th slab complete", 15),
    ("Top slab complete", 20),
    ("Finishing & plaster", 25),
    ("Possession", 15),
]


def insert_standard_milestones(conn, project_id: int) -> None:
    """All start as pending, without a proof photo."""
    conn.executemany(
        "INSERT INTO milestones (project_id, seq, name, percent_due) VALUES (?, ?, ?, ?)",
        [
            (project_id, seq, name, percent)
            for seq, (name, percent) in enumerate(STANDARD_MILESTONES, start=1)
        ],
    )
