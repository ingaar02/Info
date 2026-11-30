import time

_cache = {}


def get_cache(key):
    item = _cache.get(key)

    if not item:
        return None

    value, expires = item

    if time.time() > expires:
        del _cache[key]
        return None

    return value


def set_cache(key, value, ttl=60):
    _cache[key] = (value, time.time() + ttl)


def make_key(equipment_id, start, end):
    return f"{equipment_id}:{start}:{end}"
