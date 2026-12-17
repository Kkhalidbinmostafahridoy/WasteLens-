import base64
import io
import time
from typing import Optional, Dict, Any, List
import httpx
from app.core.config import settings
from app.core.logging import logger

class TelegramService:
    """
    Non-blocking Live Monitoring & Notification Service for WasteLens.
    Sends formatted predictions, XAI stats, heatmap overlays, and model validation reports to Telegram.
    """

    def __init__(self):
        self.bot_token = settings.TELEGRAM_BOT_TOKEN
        self.chat_id = settings.TELEGRAM_CHAT_ID

    @property
    def is_configured(self) -> bool:
        return bool(self.bot_token and self.chat_id)

    async def send_message(self, text: str, parse_mode: str = "HTML") -> bool:
        if not self.is_configured:
            return False

        url = f"https://api.telegram.org/bot{self.bot_token}/sendMessage"
        payload = {
            "chat_id": self.chat_id,
            "text": text,
            "parse_mode": parse_mode
        }

        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.post(url, json=payload)
                if resp.status_code == 200:
                    logger.info("Telegram notification message sent successfully.")
                    return True
                else:
                    logger.warning(f"Telegram sendMessage failed with status {resp.status_code}: {resp.text}")
                    return False
        except Exception as e:
            logger.error(f"Error sending Telegram message: {e}")
            return False

    async def send_photo(self, photo_bytes: bytes, caption: str = "", parse_mode: str = "HTML") -> bool:
        if not self.is_configured:
            return False

        url = f"https://api.telegram.org/bot{self.bot_token}/sendPhoto"
        data = {
            "chat_id": self.chat_id,
            "caption": caption,
            "parse_mode": parse_mode
        }
        files = {
            "photo": ("image.jpg", photo_bytes, "image/jpeg")
        }

        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.post(url, data=data, files=files)
                if resp.status_code == 200:
                    logger.info("Telegram photo sent successfully.")
                    return True
                else:
                    logger.warning(f"Telegram sendPhoto failed with status {resp.status_code}: {resp.text}")
                    return False
        except Exception as e:
            logger.error(f"Error sending Telegram photo: {e}")
            return False

    async def send_prediction_report(
        self,
        predicted_class: str,
        confidence: float,
        inference_path: str,
        model_name: str,
        xai_stats: Optional[Dict[str, Any]] = None,
        latency_breakdown: Optional[Dict[str, Any]] = None,
        cam_overlay_base64: Optional[str] = None
    ) -> bool:
        """
        Sends Type 1 (Live Prediction) + Type 2 (XAI Analysis) report with optional Grad-CAM heatmap overlay.
        """
        if not self.is_configured:
            return False

        conf_pct = round(confidence * 100, 1)
        
        # Build Markdown/HTML Notification
        msg = f"<b>♻️ WasteLens — Live Prediction</b>\n\n"
        msg += f"📌 <b>Prediction:</b> {predicted_class}\n"
        msg += f"🎯 <b>Confidence:</b> {conf_pct}%\n"
        msg += f"⚙️ <b>Model:</b> {model_name} ({inference_path})\n\n"

        if xai_stats:
            msg += f"<b>🧠 XAI / Grad-CAM Analysis</b>\n"
            hotspots = xai_stats.get("hotspots") or []
            if hotspots:
                h1 = hotspots[0] if isinstance(hotspots[0], dict) else hotspots[0].model_dump()
                msg += f"• <b>Hotspot #1:</b> {h1.get('region_label', 'N/A')}\n"
                msg += f"• <b>Position:</b> ({h1.get('posX')}%, {h1.get('posY')}%)\n"
                msg += f"• <b>Activation:</b> {h1.get('activation')}\n"
            
            msg += f"• <b>Coverage:</b> {xai_stats.get('coverage_percent', 0)}%\n"
            msg += f"• <b>Peak Activation:</b> {xai_stats.get('raw_peak_activation', 0)}\n\n"

            del_auc = xai_stats.get("deletion_auc")
            rnd_auc = xai_stats.get("random_deletion_auc")
            if del_auc is not None and rnd_auc is not None:
                grade = "🟢 EXCELLENT" if del_auc < 0.35 else ("🟡 FAIR" if del_auc < 0.55 else "🔴 WEAK")
                msg += f"<b>🔬 Faithfulness</b>\n"
                msg += f"• <b>Deletion AUC:</b> {del_auc}\n"
                msg += f"• <b>Random AUC:</b> {rnd_auc}\n"
                msg += f"• <b>Grade:</b> {grade}\n\n"

        if latency_breakdown:
            prep_ms = round(latency_breakdown.get("preprocessing_ms", 0), 1)
            inf_ms = round(latency_breakdown.get("model_inference_ms", 0), 1)
            xai_ms = round(latency_breakdown.get("xai_gradcam_ms", 0), 1)
            e2e_ms = round(latency_breakdown.get("total_e2e_ms", 0), 1)

            inf_sla = "🟢 PASS" if (prep_ms + inf_ms) < 300 else "🔴 BREACH"
            xai_sla = "🟢 PASS" if xai_ms < 1200 else "🔴 BREACH"

            msg += f"<b>⚡ Latency & Dual SLA</b>\n"
            msg += f"• <b>Preprocessing:</b> {prep_ms} ms\n"
            msg += f"• <b>Inference:</b> {inf_ms} ms (Target &lt; 300 ms) → {inf_sla}\n"
            msg += f"• <b>XAI Grad-CAM:</b> {xai_ms} ms (Target &lt; 1200 ms) → {xai_sla}\n"
            msg += f"• <b>E2E Total:</b> {e2e_ms} ms\n\n"

        msg += f"🕐 <i>{time.strftime('%d %b %Y — %H:%M:%S')}</i>"

        # If base64 heatmap is provided, send as photo
        if cam_overlay_base64 and "," in cam_overlay_base64:
            try:
                b64_data = cam_overlay_base64.split(",")[1]
                photo_bytes = base64.b64decode(b64_data)
                return await self.send_photo(photo_bytes, caption=msg)
            except Exception as e:
                logger.error(f"Failed to decode base64 heatmap overlay for Telegram: {e}")
                return await self.send_message(msg)

        return await self.send_message(msg)

    async def send_validation_report(
        self,
        dataset_name: str,
        total_samples: int,
        accuracy: float,
        macro_f1: float,
        per_class_accuracy: Dict[str, float]
    ) -> bool:
        """
        Sends Type 3 (Model Evaluation / Validation Report) for dataset performance.
        """
        if not self.is_configured:
            return False

        msg = f"<b>📊 WasteLens — Model Validation Report</b>\n\n"
        msg += f"📁 <b>Dataset:</b> {dataset_name}\n"
        msg += f"🔢 <b>Total Samples:</b> {total_samples}\n\n"
        msg += f"🎯 <b>Accuracy:</b> {round(accuracy * 100, 2)}%\n"
        msg += f"📈 <b>Macro F1:</b> {round(macro_f1 * 100, 2)}%\n\n"

        msg += f"<b>🏷️ Per-Class Performance</b>\n"
        for cls_name, acc in per_class_accuracy.items():
            msg += f"• <b>{cls_name}:</b> {round(acc * 100, 2)}%\n"

        msg += f"\n🕐 <i>{time.strftime('%d %b %Y — %H:%M:%S')}</i>"
        return await self.send_message(msg)

telegram_service = TelegramService()
