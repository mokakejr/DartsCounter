"""Les règles d'un challenge : une épreuve à jouer seul, chacun de son côté.

Cinq familles, dont tous les challenges du catalogue sont des réglages :
- fives  : comme au 51, arriver pile à `target` de cinq en cinq ;
- zero   : de `start` à zéro, pile, avec la sortie `out` ;
- close  : toucher chaque cible `marks` fois, dans l'ordre ou non ;
- points : `turns` tours pour un maximum de points, sur `targets` ou partout ;
- rounds : une cible par tour ; `miss` dit ce que coûte un tour raté.

Le compteur fait jouer (pwa-counter/src/modes/challenge.js) ; ici on vérifie que
l'épreuve est jouable, et on sait qui est meilleur que qui."""

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.models.tournament import GOAL_FEWEST_DARTS, GOAL_MAX_POINTS

BULL = 25
Number = Annotated[int, Field(ge=1, le=BULL)]


class ChallengeRules(BaseModel):
    model_config = ConfigDict(extra="forbid")

    kind: Literal["fives", "zero", "close", "points", "rounds"]
    text: str = Field(min_length=1, max_length=200)  # la règle en une phrase, telle qu'on l'affiche
    target: int | None = Field(default=None, ge=1, le=501)
    start: int | None = Field(default=None, ge=1, le=1001)
    out: Literal["single", "double"] | None = None
    targets: list[Number | Literal["D", "T"]] | None = Field(default=None, min_length=1, max_length=100)
    ring: Literal["any", "D", "T"] = "any"
    marks: int = Field(default=1, ge=1, le=9)
    order: bool = False
    turns: int | None = Field(default=None, ge=1, le=50)
    darts: int = Field(default=3, ge=1, le=3)
    miss: Literal["zero", "halve", "out", "minus"] | None = None

    @model_validator(mode="after")
    def playable(self) -> "ChallengeRules":
        needs = {
            "fives": self.target, "zero": self.start and self.out, "close": self.targets,
            "points": self.turns, "rounds": self.targets and self.miss,
        }  # fmt: skip
        if not needs[self.kind]:
            raise ValueError(f"incomplete rules for {self.kind}")
        numbers = [t for t in self.targets or [] if isinstance(t, int)]
        if any(20 < n < BULL for n in numbers):
            raise ValueError("a target is not on the board")
        if self.ring == "T" and BULL in numbers:
            raise ValueError("the bull has no triple")
        if self.kind != "rounds" and len(numbers) < len(self.targets or []):
            raise ValueError("'any double' and 'any triple' are targets for rounds only")
        if self.kind == "rounds" and self.miss == "minus" and not self.start:
            raise ValueError("incomplete rules for rounds")
        return self

    @property
    def goal(self) -> str:
        return GOAL_FEWEST_DARTS if self.kind in ("fives", "zero", "close") else GOAL_MAX_POINTS


# Les challenges lancés avant que les règles soient enregistrées.
SPRINT_51 = ChallengeRules(kind="fives", target=51, text="Finir un 51 avec le moins de fléchettes possible.").model_dump(
    exclude_none=True
)
