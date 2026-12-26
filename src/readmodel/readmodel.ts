
import fs from "fs";
import path from "path";

interface StockReadModel {
  storeId: string;
  productId: string;
  availableStock: number;
  lastUpdated: string;
}

const readModelFile = path.join(
  process.cwd(),
  "stock-read-model.json"
);

function readAll(): StockReadModel[] {
  if (!fs.existsSync(readModelFile)) {
    return [];
  }

  return JSON.parse(
    fs.readFileSync(readModelFile, "utf8")
  );
}

export function updateStockReadModel(
  storeId: string,
  productId: string,
  availableStock: number
) {
  const records = readAll();

  const existingIndex = records.findIndex(
    item =>
      item.storeId === storeId &&
      item.productId === productId
  );

  const updatedRecord: StockReadModel = {
    storeId,
    productId,
    availableStock,
    lastUpdated: new Date().toISOString()
  };

  if (existingIndex >= 0) {
    records[existingIndex] = updatedRecord;
  } else {
    records.push(updatedRecord);
  }

  fs.writeFileSync(
    readModelFile,
    JSON.stringify(records, null, 2)
  );

  console.log("Stock Read Model updated:", updatedRecord);
}

export function getStockReadModel(
  storeId: string,
  productId: string
) {
  return readAll().find(
    item =>
      item.storeId === storeId &&
      item.productId === productId
  );
}
