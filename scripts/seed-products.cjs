
const PRODUCT = "api::product.product";
const CATEGORY = "api::category.category";
const VARIANT = "api::product-variant.product-variant";
const INVENTORY = "api::inventory.inventory";

const products = [
  // ==========================================
  // SOLAR PRODUCTS
  // ==========================================
  {
    name: "Solar PV Panel 550W",
    sku: "SOL-002",
    category: "solar-products",
    price: 12500,
    compareAtPrice: 15000,
    description: "High-efficiency monocrystalline solar panel for commercial and industrial installations.",
    quantity: 50,
    variants: [
      { code: "450W", material: "Monocrystalline Silicon", size: "450W", price: 10500, quantity: 20 },
      { code: "550W", material: "Monocrystalline Silicon", size: "550W", price: 12500, quantity: 30 },
    ],
  },
  {
    name: "Solar Street Light",
    sku: "SOL-003",
    category: "solar-products",
    price: 8500,
    compareAtPrice: 10000,
    description: "Integrated solar-powered LED street light for roads and outdoor industrial facilities.",
    quantity: 25,
    variants: [
      { code: "60W", material: "Aluminium", size: "60W", price: 8500, quantity: 15 },
      { code: "100W", material: "Aluminium", size: "100W", price: 12000, quantity: 10 },
    ],
  },
  {
    name: "Solar Inverter",
    sku: "SOL-004",
    category: "solar-products",
    price: 28000,
    description: "Reliable solar inverter for efficient DC to AC power conversion.",
    quantity: 12,
  },
  {
    name: "Solar Mounting Structure",
    sku: "SOL-005",
    category: "solar-products",
    price: 15000,
    description: "Corrosion-resistant mounting structure for solar panel installations.",
    quantity: 18,
  },

  // ==========================================
  // INDUSTRIAL EQUIPMENT
  // ==========================================
  {
    name: "Industrial Centrifugal Pump",
    sku: "EQP-001",
    category: "industrial-equipment",
    price: 45000,
    compareAtPrice: 52000,
    description: "Heavy-duty centrifugal pump for industrial fluid transfer applications.",
    quantity: 8,
    variants: [
      { code: "2HP", material: "Cast Iron", size: "2 HP", price: 45000, quantity: 8 },
      { code: "5HP", material: "Cast Iron", size: "5 HP", price: 72000, quantity: 4 },
    ],
  },
  {
    name: "Hydraulic Jack",
    sku: "EQP-002",
    category: "industrial-equipment",
    price: 12000,
    description: "Heavy-duty hydraulic lifting equipment for maintenance and workshop operations.",
    quantity: 3,
    variants: [
      { code: "5T", material: "Steel", size: "5 Ton", price: 12000, quantity: 3 },
      { code: "10T", material: "Steel", size: "10 Ton", price: 18000, quantity: 0 },
    ],
  },
  {
    name: "Industrial Air Compressor",
    sku: "EQP-003",
    category: "industrial-equipment",
    price: 65000,
    compareAtPrice: 75000,
    description: "High-performance air compressor for pneumatic tools and industrial operations.",
    quantity: 6,
  },
  {
    name: "Industrial Exhaust Fan",
    sku: "EQP-004",
    category: "industrial-equipment",
    price: 8500,
    description: "Industrial ventilation fan designed for workshops and manufacturing facilities.",
    quantity: 0,
  },
  {
    name: "Electric Motor",
    sku: "EQP-005",
    category: "industrial-equipment",
    price: 18000,
    description: "Industrial electric motor for machinery and mechanical drive systems.",
    quantity: 15,
  },

  // ==========================================
  // ENGINEERING COMPONENTS
  // ==========================================
  {
    name: "Stainless Steel Flange",
    sku: "ENG-001",
    category: "engineering-components",
    price: 850,
    compareAtPrice: 1000,
    description: "Precision-machined stainless steel flange for industrial piping connections.",
    quantity: 100,
    variants: [
      { code: "SS304", material: "Stainless Steel 304", size: "50 mm", price: 850, quantity: 100 },
      { code: "SS316", material: "Stainless Steel 316", size: "50 mm", price: 1250, quantity: 50 },
    ],
  },
  {
    name: "Precision Gear",
    sku: "ENG-002",
    category: "engineering-components",
    price: 1200,
    description: "Precision-machined gear for mechanical power transmission systems.",
    quantity: 80,
    variants: [
      { code: "20T", material: "Carbon Steel", size: "20 Teeth", price: 1200, quantity: 80 },
      { code: "40T", material: "Carbon Steel", size: "40 Teeth", price: 2200, quantity: 40 },
    ],
  },
  {
    name: "Bearing Housing",
    sku: "ENG-003",
    category: "engineering-components",
    price: 1500,
    description: "Durable bearing housing for rotating shafts and industrial machinery.",
    quantity: 45,
  },
  {
    name: "Industrial Coupling",
    sku: "ENG-004",
    category: "engineering-components",
    price: 2500,
    description: "Mechanical shaft coupling for industrial power transmission applications.",
    quantity: 4,
  },
  {
    name: "Aluminium Mounting Bracket",
    sku: "ENG-005",
    category: "engineering-components",
    price: 450,
    compareAtPrice: 600,
    description: "Lightweight aluminium bracket for structural and mechanical mounting applications.",
    quantity: 150,
  },

  // ==========================================
  // CUSTOM MANUFACTURING
  // ==========================================
  {
    name: "3D Printed Prototype",
    sku: "CUS-001",
    category: "custom-manufacturing",
    price: null,
    requiresQuotations: true,
    description: "Custom 3D printed prototypes for product development and engineering validation.",
  },
  {
    name: "Custom Injection Mould",
    sku: "CUS-002",
    category: "custom-manufacturing",
    price: null,
    requiresQuotations: true,
    description: "Custom-designed injection moulds for industrial plastic manufacturing.",
  },
  {
    name: "Custom Casting Pattern",
    sku: "CUS-003",
    category: "custom-manufacturing",
    price: null,
    requiresQuotations: true,
    description: "Precision casting patterns manufactured according to customer drawings.",
  },
  {
    name: "Architectural Scale Model",
    sku: "CUS-004",
    category: "custom-manufacturing",
    price: null,
    requiresQuotations: true,
    description: "Custom architectural models for design presentation and visualization.",
  },
  {
    name: "Custom Decorative Lamp",
    sku: "CUS-005",
    category: "custom-manufacturing",
    price: 3500,
    compareAtPrice: 4200,
    description: "Custom-manufactured decorative lighting for residential and commercial spaces.",
    quantity: 20,
  },
];

// ==========================================
// SEED HELPERS
// ==========================================

function makeSlug(name) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function makeDescription(text) {
  return [
    {
      type: "paragraph",
      children: [
        {
          type: "text",
          text,
        },
      ],
    },
  ];
}

async function ensureInventory(strapi, relation, documentId, quantity) {
  const existing = await strapi.documents(INVENTORY).findFirst({
    filters: {
      [relation]: {
        documentId: { $eq: documentId },
      },
    },
  });

  if (existing) {
    console.log("  Inventory already exists");
    return;
  }

  await strapi.documents(INVENTORY).create({
    data: {
      [relation]: {
        connect: [documentId],
      },
      quantity,
      reservedQuantity: 0,
      lowStockThreshold: 5,
      allowBackorder: false,
    },
  });

  console.log(`  Inventory created: ${quantity} units`);
}

// ==========================================
// MAIN SEED FUNCTION
// ==========================================

async function seedProducts(strapi) {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Demo seeding is disabled in production.");
  }

  const categories = await strapi.documents(CATEGORY).findMany({
    status: "published",
  });

  const categoryMap = new Map(
    categories.map((category) => [
      category.slug,
      category.documentId,
    ])
  );

  // Validate categories before writing records.
  for (const item of products) {
    if (!categoryMap.has(item.category)) {
      throw new Error(`Missing category: ${item.category}`);
    }
  }

  let createdProducts = 0;
  let createdVariants = 0;

  for (const item of products) {
    const sku = `DEMO-IND-${item.sku}`;

    let product = await strapi.documents(PRODUCT).findFirst({
      filters: {
        sku: { $eq: sku },
      },
    });

    if (!product) {
      product = await strapi.documents(PRODUCT).create({
        status: "published",
        data: {
          name: item.name,
          slug: `demo-${makeSlug(item.name)}`,
          sku,
          shortDescription: item.description,
          description: makeDescription(item.description),
          price: item.price,
          compareAtPrice: item.compareAtPrice ?? null,
          currency: "INR",
          requiresQuotations: item.requiresQuotations ?? false,
          category: {
            connect: [categoryMap.get(item.category)],
          },
        },
      });

      createdProducts++;
      console.log(`Created product: ${item.name}`);
    } else {
      console.log(`Product already exists: ${item.name}`);
    }

    // Quotation-only products do not require stock.
    if (item.requiresQuotations) {
      continue;
    }

    // Products with variants use variant inventory only.
    if (item.variants?.length) {
      for (const variantData of item.variants) {
        const variantSku = `${sku}-${variantData.code}`;

        let variant = await strapi.documents(VARIANT).findFirst({
          filters: {
            sku: { $eq: variantSku },
          },
        });

        if (!variant) {
          variant = await strapi.documents(VARIANT).create({
            status: "published",
            data: {
              sku: variantSku,
              material: variantData.material,
              size: variantData.size,
              price: variantData.price,
              isActive: true,
              product: {
                connect: [product.documentId],
              },
            },
          });

          createdVariants++;
          console.log(`  Created variant: ${variantSku}`);
        }

        await ensureInventory(
          strapi,
          "product_variant",
          variant.documentId,
          variantData.quantity
        );
      }
    } else {
      // Products without variants use parent inventory.
      await ensureInventory(
        strapi,
        "product",
        product.documentId,
        item.quantity ?? 0
      );
    }
  }

  console.log("\n==========================================");
  console.log("PRODUCT SEED COMPLETED");
  console.log(`New products: ${createdProducts}`);
  console.log(`New variants: ${createdVariants}`);
  console.log("==========================================");

  return {
    createdProducts,
    createdVariants,
  };
}

module.exports = seedProducts;
