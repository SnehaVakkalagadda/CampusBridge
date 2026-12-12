#!/usr/bin/env python3
import argparse
from app.seed import seed_database


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Initialize and seed CampusBridge SQLite database.")
    parser.add_argument("--reset", action="store_true", help="Drop and recreate all tables before seeding.")
    args = parser.parse_args()
    seed_database(force_reset=args.reset)
    print("CampusBridge database initialized and seeded successfully.")
