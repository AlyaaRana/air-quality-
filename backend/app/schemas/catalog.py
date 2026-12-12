from .base import ApiModel


class CityOut(ApiModel):
    id: str
    name: str


class StationOut(ApiModel):
    id: str
    name: str
    city: str
    latitude: float
    longitude: float
    status: str
