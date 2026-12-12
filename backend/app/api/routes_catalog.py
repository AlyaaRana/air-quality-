from fastapi import APIRouter, Query

from ..data import catalog
from ..schemas.catalog import CityOut, StationOut

router = APIRouter(prefix="/api", tags=["catalog"])


@router.get("/cities", response_model=list[CityOut])
def read_cities() -> list[CityOut]:
    return [CityOut(id=city.id, name=city.name) for city in catalog.list_cities()]


@router.get("/stations", response_model=list[StationOut])
def read_stations(
    city: str | None = Query(None, min_length=1, description="Nama kota atau cityId"),
) -> list[StationOut]:
    return [
        StationOut(
            id=station.id,
            name=station.name,
            city=catalog.city_name(station.city_id),
            latitude=station.latitude,
            longitude=station.longitude,
            status=station.status,
        )
        for station in catalog.list_stations(city)
    ]
