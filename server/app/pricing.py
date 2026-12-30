# THE one price function. Every total shown anywhere comes from here.
from app.config import (
    BOOKING_TOKEN,
    GST_PERCENT,
    LTV_SLABS,
    REGISTRATION_PERCENT,
    RERA_MAX_BEFORE_AGREEMENT,
    STAMP_DUTY_PERCENT,
)


def round_half_up(x: float) -> int:
    return int(x + 0.5)


def price_breakdown(u) -> dict:
    """u = a units row (or any mapping with the same fields)."""
    agreement = u["base_price"] + u["floor_rise_charge"] + u["parking_charge"]
    gst = round_half_up((u["base_price"] + u["floor_rise_charge"]) * GST_PERCENT / 100)
    stamp = round_half_up(agreement * STAMP_DUTY_PERCENT / 100)
    reg = round_half_up(agreement * REGISTRATION_PERCENT / 100)
    total = agreement + gst + stamp + reg + u["maintenance_deposit"]
    return {
        "base_price": u["base_price"],
        "floor_rise_charge": u["floor_rise_charge"],
        "parking_charge": u["parking_charge"],
        "gst": gst,
        "stamp_duty": stamp,
        "registration_fee": reg,
        "maintenance_deposit": u["maintenance_deposit"],
        "total_price": total,
        "price_per_carpet_sqft": round_half_up(total / u["carpet_area"]),
        "price_per_super_sqft": round_half_up(total / u["super_area"]),
        "rates": {
            "gst_percent": GST_PERCENT,
            "stamp_duty_percent": STAMP_DUTY_PERCENT,
            "registration_percent": REGISTRATION_PERCENT,
        },
    }


def total_price(u) -> int:
    return price_breakdown(u)["total_price"]


def property_cost(u) -> int:
    """What Aashray (the builder) is paid: no government charges, no maintenance deposit."""
    p = price_breakdown(u)
    return p["base_price"] + p["floor_rise_charge"] + p["parking_charge"] + p["gst"]


def agreement_dues(u) -> dict:
    """What the buyer pays with the Agreement for Sale, and to whom (CONTRACT 10.4)."""
    p = price_breakdown(u)
    ours, government = agreement_amount(u), government_charges(u)
    return {
        "property_cost": property_cost(u),
        "rera_percent": RERA_MAX_BEFORE_AGREEMENT,
        "ten_percent": ours + BOOKING_TOKEN,
        "token_paid": BOOKING_TOKEN,
        "agreement_amount": ours,
        "stamp_duty": p["stamp_duty"],
        "registration_fee": p["registration_fee"],
        "govt_charges": government,
        "total_to_pay": ours + government,
    }


def government_charges(u) -> int:
    p = price_breakdown(u)
    return p["stamp_duty"] + p["registration_fee"]


def agreement_amount(u) -> int:
    """Token + this = exactly 10% of the property cost, the RERA limit before the agreement."""
    return round_half_up(property_cost(u) * RERA_MAX_BEFORE_AGREEMENT / 100) - BOOKING_TOKEN


def ltv_percent(loan_amount: int) -> int:
    """RBI: how much of the property cost a loan of this size may cover."""
    return next(percent for limit, percent in LTV_SLABS if limit is None or loan_amount <= limit)


def max_loan(cost: int) -> int:
    """The biggest loan RBI allows for this property cost, rounded down to a rupee."""
    return max(
        min(cost * percent // 100, limit or cost) for limit, percent in LTV_SLABS
    )
