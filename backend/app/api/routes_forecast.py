from fastapi import APIRouter, Depends, Query

from ..api.deps import get_forecast_service
from ..schemas.forecast import CityForecastResponse, ForecastResponse
from ..services.forecast_service import ForecastService

router = APIRouter(prefix="/api", tags=["forecast"])


@router.get("/forecast", response_model=ForecastResponse)
def read_forecast(
    city: str = Query(..., min_length=1, description="Nama kota atau cityId"),
    station: str = Query(..., min_length=1, description="Nama stasiun atau stationId"),
    horizonHours: int = Query(..., description="Horizon prediksi: 24, 48, atau 72 jam"),
    service: ForecastService = Depends(get_forecast_service),
) -> ForecastResponse:
    return service.get_forecast(city, station, horizonHours)


@router.get("/forecast/city", response_model=CityForecastResponse)
def read_city_forecast(
    city: str = Query(..., min_length=1, description="Nama kota atau cityId"),
    horizonHours: int = Query(..., description="Horizon prediksi: 24, 48, atau 72 jam"),
    service: ForecastService = Depends(get_forecast_service),
) -> CityForecastResponse:
    return service.get_city_forecast(city, horizonHours)
