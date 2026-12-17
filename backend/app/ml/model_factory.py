import torch
import torch.nn as nn
import torchvision.models as models
from app.core.config import NUM_CLASSES


def create_mobilenet_v3_large(num_classes: int = NUM_CLASSES) -> nn.Module:
    """
    Creates MobileNetV3-Large with the confirmed production classifier head:
      [0] Linear(960 -> 1280)
      [1] Hardswish()
      [2] Dropout(p=0.2, inplace=True)
      [3] Linear(1280 -> num_classes)   <-- only this layer is replaced from default
    Matches checkpoint keys: classifier.0.*, classifier.3.*
    """
    model = models.mobilenet_v3_large(weights=None)
    # Replace only the final output layer to match num_classes
    model.classifier[3] = nn.Linear(in_features=1280, out_features=num_classes)
    return model


def create_densenet121(num_classes: int = NUM_CLASSES) -> nn.Module:
    """
    Creates DenseNet121 with a single Linear classifier:
      classifier: Linear(1024 -> num_classes)
    Matches checkpoint key: classifier.*
    """
    model = models.densenet121(weights=None)
    in_features = model.classifier.in_features  # 1024
    model.classifier = nn.Linear(in_features, num_classes)
    return model


def create_resnet50(num_classes: int = NUM_CLASSES) -> nn.Module:
    """
    Creates ResNet50 with a single Linear fully-connected head:
      fc: Linear(2048 -> num_classes)
    Matches checkpoint key: fc.*
    """
    model = models.resnet50(weights=None)
    in_features = model.fc.in_features  # 2048
    model.fc = nn.Linear(in_features, num_classes)
    return model


def create_efficientnet_b0(num_classes: int = NUM_CLASSES) -> nn.Module:
    """
    Creates EfficientNet-B0 (RESEARCH ONLY — never loaded in production cascade).
    Classifier: Sequential([Dropout, Linear(1280 -> num_classes)])
    """
    model = models.efficientnet_b0(weights=None)
    in_features = model.classifier[1].in_features  # 1280
    model.classifier[1] = nn.Linear(in_features, num_classes)
    return model


class ModelFactory:
    @staticmethod
    def get_model(model_name: str, num_classes: int = NUM_CLASSES) -> nn.Module:
        """
        Returns an unweighted model instance matching the actual production checkpoint architecture.
        """
        name_lower = model_name.lower().replace("-", "_").replace(" ", "_")

        if "mobilenet" in name_lower:
            return create_mobilenet_v3_large(num_classes=num_classes)
        elif "densenet" in name_lower:
            return create_densenet121(num_classes=num_classes)
        elif "resnet" in name_lower:
            return create_resnet50(num_classes=num_classes)
        elif "efficientnet" in name_lower:
            return create_efficientnet_b0(num_classes=num_classes)
        else:
            raise ValueError(f"Unsupported model architecture: '{model_name}'")
