import uuid
from datetime import datetime
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

Role = Literal["ADMIN", "WAREHOUSE", "SALES"]
TransactionType = Literal["IN", "OUT"]
ActivityKind = Literal["product", "price", "category", "user", "stock"]


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ---------- Auth ----------

class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=200)


class RefreshRequest(BaseModel):
    refresh_token: str = Field(min_length=10)


class TokenPair(BaseModel):
    access_token: str
    refresh_token: str
    token_type: Literal["bearer"] = "bearer"
    expires_in: int


class UserRead(ORMModel):
    id: uuid.UUID
    name: str
    email: str
    role: Role
    active: bool
    lastActive: datetime | None
    tint: str

    @classmethod
    def from_model(cls, user) -> "UserRead":
        return cls(
            id=user.id,
            name=user.full_name,
            email=user.email,
            role=user.role,
            active=user.is_active,
            lastActive=user.last_active,
            tint=user.tint,
        )


class AuthResult(TokenPair):
    user: UserRead


# ---------- Category ----------

class CategoryCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    description: str = Field(default="", max_length=500)

    @field_validator("name")
    @classmethod
    def strip_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Nama kategori wajib diisi.")
        return value


class CategoryUpdate(CategoryCreate):
    pass


class CategoryRead(ORMModel):
    id: int
    name: str
    description: str
    createdAt: datetime

    @classmethod
    def from_model(cls, category) -> "CategoryRead":
        return cls(
            id=category.id,
            name=category.name,
            description=category.description,
            createdAt=category.created_at,
        )


# ---------- Product ----------

UNIT_VALUES = {
    "pcs",
    "rim",
    "box",
    "pack",
    "set",
    "roll",
    "jerigen",
    "lembar",
}


class ProductBase(BaseModel):
    sku: str = Field(min_length=1, max_length=50, pattern=r"^[A-Za-z0-9-]+$")
    name: str = Field(min_length=1, max_length=200)
    categoryId: int
    unit: str = "pcs"
    minStock: int = Field(default=5, ge=0)
    costPrice: Decimal = Field(default=Decimal("0"), ge=0)
    sellingPrice: Decimal = Field(default=Decimal("0"), ge=0)

    @field_validator("sku")
    @classmethod
    def normalize_sku(cls, value: str) -> str:
        return value.strip().upper()

    @field_validator("name")
    @classmethod
    def strip_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Nama produk wajib diisi.")
        return value

    @field_validator("unit")
    @classmethod
    def valid_unit(cls, value: str) -> str:
        if value not in UNIT_VALUES:
            raise ValueError("Satuan tidak dikenal.")
        return value

    @field_validator("costPrice", "sellingPrice")
    @classmethod
    def quantize_money(cls, value: Decimal) -> Decimal:
        return value.quantize(Decimal("0.01"))


class ProductCreate(ProductBase):
    stock: int = Field(default=0, ge=0)


class ProductUpdate(ProductBase):
    pass


class ProductRead(ORMModel):
    id: uuid.UUID
    sku: str
    name: str
    categoryId: int | None
    unit: str
    stock: int
    minStock: int
    costPrice: Decimal
    sellingPrice: Decimal
    active: bool
    createdAt: datetime
    updatedAt: datetime

    @classmethod
    def from_model(cls, product) -> "ProductRead":
        return cls(
            id=product.id,
            sku=product.sku,
            name=product.name,
            categoryId=product.category_id,
            unit=product.unit,
            stock=product.current_stock,
            minStock=product.min_stock,
            costPrice=product.cost_price,
            sellingPrice=product.selling_price,
            active=product.is_active,
            createdAt=product.created_at,
            updatedAt=product.updated_at,
        )


# ---------- Transactions ----------

class StockInRequest(BaseModel):
    productId: uuid.UUID
    qty: int = Field(ge=1)
    unitCost: Decimal = Field(ge=0)
    refNumber: str = Field(min_length=1, max_length=80)
    notes: str = Field(default="", max_length=1000)
    transactionDate: datetime
    updateMasterCost: bool = False

    @field_validator("unitCost")
    @classmethod
    def quantize_cost(cls, value: Decimal) -> Decimal:
        return value.quantize(Decimal("0.01"))

    @field_validator("refNumber")
    @classmethod
    def strip_ref(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Nomor PO atau referensi wajib diisi.")
        return value


class StockOutRequest(BaseModel):
    productId: uuid.UUID
    qty: int = Field(ge=1)
    unitInvoicePrice: Decimal = Field(ge=0)
    refNumber: str = Field(min_length=1, max_length=80)
    notes: str = Field(default="", max_length=1000)
    transactionDate: datetime

    @field_validator("unitInvoicePrice")
    @classmethod
    def quantize_invoice(cls, value: Decimal) -> Decimal:
        return value.quantize(Decimal("0.01"))

    @field_validator("refNumber")
    @classmethod
    def strip_ref(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Nomor invoice wajib diisi.")
        return value


class TransactionRead(ORMModel):
    id: uuid.UUID
    type: TransactionType
    refNumber: str
    productId: uuid.UUID
    qty: int
    unitCostSnapshot: Decimal
    totalCostAmount: Decimal
    unitInvoicePrice: Decimal | None
    totalInvoiceAmount: Decimal | None
    realizedProfit: Decimal | None
    notes: str
    actorId: uuid.UUID | None
    transactionDate: datetime
    createdAt: datetime

    @classmethod
    def from_model(cls, trx) -> "TransactionRead":
        return cls(
            id=trx.id,
            type=trx.transaction_type,
            refNumber=trx.ref_number,
            productId=trx.product_id,
            qty=trx.qty,
            unitCostSnapshot=trx.unit_cost_snapshot,
            totalCostAmount=trx.total_cost_amount,
            unitInvoicePrice=trx.unit_invoice_price,
            totalInvoiceAmount=trx.total_invoice_amount,
            realizedProfit=trx.realized_profit,
            notes=trx.notes,
            actorId=trx.created_by,
            transactionDate=trx.transaction_date,
            createdAt=trx.created_at,
        )


class TransactionSummary(BaseModel):
    inCount: int
    outCount: int
    unitsIn: int
    purchaseValue: Decimal
    unitsOut: int
    cogs: Decimal
    revenue: Decimal
    profit: Decimal
    marginPct: float


class TransactionList(BaseModel):
    items: list[TransactionRead]
    total: int
    summary: TransactionSummary


# ---------- Users ----------

class UserCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: EmailStr
    role: Role

    @field_validator("name")
    @classmethod
    def strip_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Nama pengguna wajib diisi.")
        return value


class UserUpdate(BaseModel):
    role: Role | None = None
    active: bool | None = None


# ---------- Activities ----------

class ActivityRead(ORMModel):
    id: uuid.UUID
    actorId: uuid.UUID | None
    kind: ActivityKind
    message: str
    detail: str
    at: datetime

    @classmethod
    def from_model(cls, activity) -> "ActivityRead":
        return cls(
            id=activity.id,
            actorId=activity.actor_id,
            kind=activity.kind,
            message=activity.message,
            detail=activity.detail,
            at=activity.at,
        )


# ---------- Dashboard ----------

class DashboardSummary(BaseModel):
    inventory: dict
    sales: TransactionSummary
    period: dict


class RawList(BaseModel):
    items: list[Annotated[dict, Field()]]
