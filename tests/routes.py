"""Every address the API answers, for the tests that check a rule on all of them."""
from fastapi.routing import RouteContext, iter_route_contexts

from app.main import app


def all_routes() -> "list[RouteContext]":
    """FastAPI keeps included routers whole, so app.routes alone shows only a few addresses and such a test would check
    almost nothing."""
    routes = [route for route in iter_route_contexts(app.routes) if route.path and route.methods]
    assert len(routes) > 30, "the routes were not found"
    return routes
