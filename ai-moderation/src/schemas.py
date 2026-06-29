from pydantic import BaseModel, Field, HttpUrl
from typing import List


class ModerateVideoRequest(BaseModel):
    video_url: HttpUrl = Field(..., description="Direct URL to the uploaded video file")


class ModerationDetails(BaseModel):
    violence: float = Field(0.0, ge=0.0, le=1.0, description="Violence probability score")
    adult: float = Field(0.0, ge=0.0, le=1.0, description="Adult content probability score")
    offensive: float = Field(0.0, ge=0.0, le=1.0, description="Offensive content probability score")
    spam: float = Field(0.0, ge=0.0, le=1.0, description="Spam/irrelevant content probability")


from typing import Optional


class ModerateVideoResponse(BaseModel):
    verdict: str = Field(..., description="'approved', 'flagged', or 'rejected'")
    confidence: float = Field(..., ge=0.0, le=1.0, description="Model confidence in the verdict")
    is_football_related: bool = Field(..., description="Whether the video contains football/soccer content")
    inappropriate_content: bool = Field(..., description="Whether inappropriate content was detected")
    flags: List[str] = Field(default_factory=list, description="List of flagged categories")
    details: ModerationDetails = Field(..., description="Detailed scores per moderation category")
    professional_status: str = Field(
        ..., description="'professional', 'non-professional', or 'irrelevant'"
    )


class BatchItemResponse(BaseModel):
    filename: str = Field(..., description="Original filename of the video")
    result: Optional[ModerateVideoResponse] = Field(None, description="Moderation result (null if error)")
    error: Optional[str] = Field(None, description="Error message if processing failed")


class BatchModerateResponse(BaseModel):
    total: int = Field(..., description="Total number of videos submitted")
    results: List[BatchItemResponse] = Field(..., description="Per-video moderation results")
