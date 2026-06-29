import cv2
import sys

print("OpenCV version:", cv2.__version__)
print("OpenCV path:", cv2.__file__)

if "contrib" in cv2.__file__.lower():
    print("❌ ERROR: opencv-contrib-python detected!")
    sys.exit(1)

print("✅ OpenCV configuration OK")
