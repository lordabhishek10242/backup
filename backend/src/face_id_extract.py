import cv2

def extract_face_from_id(image_path: str, output_path: str):
    """
    TEMP DUMMY:
    - reads full image and resizes to 112
    - saves as face crop
    Replace this with your real ID-face extraction file.
    """
    img = cv2.imread(image_path)
    if img is None:
        return None

    crop = cv2.resize(img, (112, 112))
    cv2.imwrite(output_path, crop)
    return output_path
