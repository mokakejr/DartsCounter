from fastapi import APIRouter, HTTPException, Response

from app.schemas.player import ProfileUpdate
from app.services.fighters import tinted

router = APIRouter(tags=["fighters"])


@router.get("/fighters/{name}.webp")
def fighter_image(name: str) -> Response:
    """Un perso dans les couleurs choisies par son joueur. Les persos sans couleur à
    eux sont des fichiers du site. Le nom dit tout : l'image ne change jamais."""
    fighter, _, view = name.partition("@")
    try:
        ProfileUpdate(fighter=fighter)
    except ValueError:
        raise HTTPException(404, "Unknown fighter")
    if "~" not in fighter or view not in ("", "duel"):
        raise HTTPException(404, "Unknown fighter")
    return Response(
        tinted(fighter, duel=view == "duel"),
        media_type="image/webp",
        headers={"Cache-Control": "public, max-age=31536000, immutable"},
    )
