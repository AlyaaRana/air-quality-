from fastapi import APIRouter, Depends, Query

from ..api.deps import get_model_service
from ..schemas.model import ModelAccuracy, ModelFeatures, ModelSummary
from ..services.model_service import ModelService

router = APIRouter(prefix="/api/model", tags=["model"])


@router.get("/summary", response_model=ModelSummary)
def read_summary(
    city: str = Query(..., min_length=1, description="Nama kota atau cityId"),
    service: ModelService = Depends(get_model_service),
) -> ModelSummary:
    return service.summary(city)


@router.get("/accuracy", response_model=ModelAccuracy)
def read_accuracy(
    city: str = Query(..., min_length=1, description="Nama kota atau cityId"),
    horizonHours: int = Query(..., description="Horizon prediksi: 24, 48, atau 72 jam"),
    service: ModelService = Depends(get_model_service),
) -> ModelAccuracy:
    return service.accuracy(city, horizonHours)


@router.get("/features", response_model=ModelFeatures)
def read_features(
    city: str = Query(..., min_length=1, description="Nama kota atau cityId"),
    horizonHours: int = Query(..., description="Horizon prediksi: 24, 48, atau 72 jam"),
    service: ModelService = Depends(get_model_service),
) -> ModelFeatures:
    return service.features(city, horizonHours)
