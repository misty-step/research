"""Applies the generator's rules to every puzzle in Moku's published bank. Usage: python3 recount.py bank.json"""
import json, sys

puzzles = json.load(open(sys.argv[1]))["puzzles"]
GAP = {19: (8, 0.15, 6.5), 13: (6, 0.20, 5)}  # score lead, lowest win chance, score a trap must lose


def best_move(p):
    lead, floor, _ = GAP.get(p["board_size"], (None, None, None))
    return (p["winrate_gap"] >= 0.25 and p["winrate_best"] >= 0.4) or bool(
        lead and p["score_lead_gap"] >= lead and p["winrate_best"] >= floor)


def beats_passing(p):
    lead = GAP.get(p["board_size"], (None,))[0]
    return p["winrate_lead_vs_pass"] >= 0.35 or bool(lead and p["score_lead_vs_pass"] >= lead)


def traps(p):
    cost = GAP.get(p["board_size"], (None, None, None))[2]
    moves = [t["move"] for t in p["traps"]]
    return (len(moves) >= 2 and len(set(moves)) == len(moves) and p["solution_move"] not in moves and all(
        (t["winrate_drop"] >= 0.2 or bool(cost and (t.get("score_drop") or 0) >= cost))
        and 2 <= len(t["refutation_pv"]) <= 5 for t in p["traps"]))


print(len(puzzles), "puzzles")
for name, rule in [("best move", best_move), ("beats passing", beats_passing), ("traps", traps)]:
    failed = [p for p in puzzles if not rule(p)]
    print(f"{name}: {len(failed)} fail", *[f'{p["id"]} ({p["verified_by"]}, {len(p["traps"])} trap)' for p in failed])
