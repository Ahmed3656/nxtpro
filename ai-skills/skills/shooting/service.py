from typing import Optional

from ultralytics import YOLO

from .analyzer import ShootingAnalyzer, ShootingConfig


class ShootingService:
    def __init__(self, model_path: str = "models/football_yolo_tuned.pt", config: Optional[ShootingConfig] = None):
        self.model_path = model_path
        self.config = config or ShootingConfig()
        self.model = None

    def load_resources(self):
        if self.model is None:
            self.model = YOLO(self.model_path)

    def process_content(self, video_path: str, output_path: str, progress_callback=None, config: Optional[ShootingConfig] = None):
        self.load_resources()
        analyzer = ShootingAnalyzer(self.model, config or self.config)
        return analyzer.analyze_video(video_path, output_path, progress_callback=progress_callback)
