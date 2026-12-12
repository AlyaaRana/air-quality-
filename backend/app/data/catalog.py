"""City and station master data.

The catalogue mirrors the five cities in the frontend's ``mockForecastData.ts``
but uses stable slugs (``semarang``, ``simpang-lima``) as identifiers.

Until the database layer exists, this module is the single source of truth.
"""

from __future__ import annotations

from dataclasses import dataclass

from ..core.errors import NotFoundError


@dataclass(frozen=True)
class Station:
    id: str
    name: str
    city_id: str
    latitude: float
    longitude: float
    status: str = "active"
    # Synthetic-model parameters (replace with observations later).
    offset: float = 0.0
    phase: float = 0.0


@dataclass(frozen=True)
class City:
    id: str
    name: str
    latitude: float
    longitude: float
    base_aqi: float
    stations: tuple[Station, ...]


def _city(
    city_id: str,
    name: str,
    latitude: float,
    longitude: float,
    base_aqi: float,
    stations: tuple[tuple[str, str, float, float, float], ...],
) -> City:
    built = tuple(
        Station(
            id=station_id,
            name=station_name,
            city_id=city_id,
            latitude=station_lat,
            longitude=station_lon,
            offset=offset,
            phase=index * 0.7,
        )
        for index, (station_id, station_name, station_lat, station_lon, offset) in enumerate(stations)
    )
    return City(
        id=city_id,
        name=name,
        latitude=latitude,
        longitude=longitude,
        base_aqi=base_aqi,
        stations=built,
    )


_CITIES: tuple[City, ...] = (
    _city(
        "semarang",
        "Semarang",
        -6.9932,
        110.4203,
        66,
        (
            ("pantai-marina", "Pantai Marina", -6.9459, 110.3917, -24),
            ("kota-lama", "Kota Lama", -6.9683, 110.4279, 4),
            ("tugu-muda", "Tugu Muda", -6.9837, 110.4090, 16),
            ("simpang-lima", "Simpang Lima", -6.9932, 110.4203, 12),
            ("tembalang", "Tembalang", -7.0554, 110.4390, -30),
        ),
    ),
    _city(
        "jakarta",
        "Jakarta",
        -6.2088,
        106.8456,
        96,
        (
            ("ancol", "Ancol", -6.1223, 106.8317, -24),
            ("kota-tua", "Kota Tua", -6.1352, 106.8133, 4),
            ("bundaran-hi", "Bundaran HI", -6.1944, 106.8229, 16),
            ("senayan", "Senayan", -6.2278, 106.8000, 12),
            ("pulo-gadung", "Pulo Gadung", -6.1878, 106.8956, -30),
        ),
    ),
    _city(
        "bandung",
        "Bandung",
        -6.9175,
        107.6191,
        78,
        (
            ("dago", "Dago", -6.8840, 107.6135, -24),
            ("alun-alun", "Alun-Alun", -6.9210, 107.6071, 4),
            ("gedung-sate", "Gedung Sate", -6.9025, 107.6188, 16),
            ("pasteur", "Pasteur", -6.8937, 107.5937, 12),
            ("buah-batu", "Buah Batu", -6.9410, 107.6315, -30),
        ),
    ),
    _city(
        "surabaya",
        "Surabaya",
        -7.2575,
        112.7521,
        84,
        (
            ("kenjeran", "Kenjeran", -7.2490, 112.7872, -24),
            ("tunjungan", "Tunjungan", -7.2581, 112.7385, 4),
            ("darmo", "Darmo", -7.2819, 112.7421, 16),
            ("rungkut", "Rungkut", -7.3266, 112.7874, 12),
            ("wonokromo", "Wonokromo", -7.3021, 112.7345, -30),
        ),
    ),
    _city(
        "yogyakarta",
        "Yogyakarta",
        -7.7956,
        110.3695,
        60,
        (
            ("malioboro", "Malioboro", -7.7933, 110.3661, -24),
            ("tugu", "Tugu", -7.7828, 110.3671, 4),
            ("kotagede", "Kotagede", -7.8170, 110.3960, 16),
            ("condongcatur", "Condongcatur", -7.7570, 110.3870, 12),
            ("jombor", "Jombor", -7.7420, 110.3550, -30),
        ),
    ),
)

_CITIES_BY_ID: dict[str, City] = {city.id: city for city in _CITIES}

_CITIES_BY_KEY: dict[str, City] = {}
for _city_entry in _CITIES:
    _CITIES_BY_KEY[_city_entry.id.casefold()] = _city_entry
    _CITIES_BY_KEY[_city_entry.name.casefold()] = _city_entry

_STATIONS_BY_KEY: dict[str, dict[str, Station]] = {}
for _city_entry in _CITIES:
    city_stations: dict[str, Station] = {}
    for _station_entry in _city_entry.stations:
        city_stations[_station_entry.id.casefold()] = _station_entry
        city_stations[_station_entry.name.casefold()] = _station_entry
    _STATIONS_BY_KEY[_city_entry.id] = city_stations


def list_cities() -> list[City]:
    return list(_CITIES)


def list_stations(city_query: str | None = None) -> list[Station]:
    if city_query is None:
        return [station for city in _CITIES for station in city.stations]
    return list(get_city(city_query).stations)


def city_name(city_id: str) -> str:
    return _CITIES_BY_ID[city_id].name


def get_city(city_query: str) -> City:
    key = city_query.strip().casefold()
    city = _CITIES_BY_KEY.get(key)
    if city is None:
        raise NotFoundError(
            f"Kota '{city_query}' tidak ditemukan.",
            code="CITY_NOT_FOUND",
        )
    return city


def get_station(city: City, station_query: str) -> Station:
    key = station_query.strip().casefold()
    station = _STATIONS_BY_KEY[city.id].get(key)
    if station is None:
        raise NotFoundError(
            f"Stasiun '{station_query}' tidak ditemukan di {city.name}.",
            code="STATION_NOT_FOUND",
        )
    return station
