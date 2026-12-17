from PIL import Image
import torch
from torchvision import transforms
from app.core.config import IMAGE_SIZE

transform = transforms.Compose([
    transforms.Resize((IMAGE_SIZE, IMAGE_SIZE)),
    transforms.ToTensor(),
    transforms.Normalize(
        mean=[0.485, 0.456, 0.406],
        std=[0.229, 0.224, 0.225]
    ),
])

def preprocess_image(image: Image.Image) -> torch.Tensor:
    """
    Preprocess PIL Image into PyTorch Tensor matching training standard.
    Ensures input image is RGB, resized to (224, 224), normalized with ImageNet mean/std,
    and batched with dimension [1, 3, 224, 224].
    """
    image = image.convert("RGB")
    tensor = transform(image)
    return tensor.unsqueeze(0)
