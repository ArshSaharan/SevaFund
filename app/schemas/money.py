"""Amounts of money in requests, in rupees and rounded to the paisa."""
from typing import Annotated, Any

from pydantic import AfterValidator, BeforeValidator, Field
from pydantic_core import PydanticKnownError

# ₹100 crore.  Not a policy: it only keeps absurd numbers out of the database, the totals and Razorpay.
MAX_RUPEES = 1_000_000_000


def _number(value: Any) -> Any:
    if isinstance(value, bool):                      # would otherwise count as ₹1
        raise PydanticKnownError("float_type")
    return value


def _to_the_paisa(value: float) -> float:
    return round(value, 2)


# At least ₹1, which is also the least Razorpay takes.  Infinity and "not a number" are refused in every spelling.
Rupees = Annotated[float, BeforeValidator(_number), Field(ge=1, le=MAX_RUPEES, allow_inf_nan=False), AfterValidator(_to_the_paisa)]
RupeesOrZero = Annotated[float, BeforeValidator(_number), Field(ge=0, le=MAX_RUPEES, allow_inf_nan=False), AfterValidator(_to_the_paisa)]
