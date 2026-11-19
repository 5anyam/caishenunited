'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Search, ChevronRight, ArrowLeft, Smartphone, X } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { fetchProducts } from '../../../lib/woocommerceApi';
import { productToSlug } from '../../../lib/slug';

// --- CONSTANTS ---
// Folders are managed in WordPress: Products → Shop by Device (Caishen Device Categories plugin).
// This list is only a fallback if the plugin feed is unreachable or empty.
const DEVICE_PARENT_SLUG = 'apple';
const DEVICE_FEED_URL = `https://cms.caishenunited.com/wp-json/caishen/v1/device-categories/${DEVICE_PARENT_SLUG}`;

interface Folder {
  key: string;
  name: string;
  image?: string;
  keywords: string[];
  categoryId?: number;
}

const FALLBACK_FOLDERS: Folder[] = [
  { key: '18', name: 'iPhone 18 Series', keywords: ['iphone 18'] },
  { key: 'girlish', name: 'Girlish Covers', keywords: ['girlish'] },
  { key: '17', name: 'iPhone 17 Series', keywords: ['iphone 17'] },
  { key: '16', name: 'iPhone 16 Series', keywords: ['iphone 16'] },
  { key: '15', name: 'iPhone 15 Series', keywords: ['iphone 15'] },
  { key: '14', name: 'iPhone 14 Series', keywords: ['iphone 14'] },
  { key: 'older', name: 'Classic iPhones', keywords: ['iphone 13', 'iphone 12', 'iphone 11', 'iphone x', 'iphone se'] },
];

interface FeedChild {
  id: number;
  name: string;
  slug: string;
  image?: string;
  keywords?: string[];
}

async function fetchFolders(): Promise<{ title: string; folders: Folder[] }> {
  try {
    const res = await fetch(DEVICE_FEED_URL);
    if (!res.ok) throw new Error(String(res.status));
    const data = (await res.json()) as { parent?: { name?: string }; children?: FeedChild[] };
    const children = Array.isArray(data.children) ? data.children : [];
    if (children.length === 0) throw new Error('empty');
    return {
      title: data.parent?.name || 'Apple',
      folders: children.map((c) => ({
        key: c.slug,
        name: c.name,
        image: c.image || undefined,
        keywords: (c.keywords || []).map((k) => k.toLowerCase()).filter(Boolean),
        categoryId: c.id,
      })),
    };
  } catch {
    return { title: 'Apple', folders: FALLBACK_FOLDERS };
  }
}

// --- TYPES ---
interface Category {
  id: number;
  name: string;
  slug?: string;
}

interface ImageData {
  src: string;
}

interface Attribute {
  option: string;
}

interface Product {
  id: number;
  name: string;
  slug: string;
  price: string;
  regular_price: string;
  description?: string;
  short_description?: string;
  images?: ImageData[]; 
  categories?: Category[];
  attributes?: Attribute[];
  date_created?: string;
}

// --- HELPER FUNCTIONS ---
// A product belongs to a folder if it's assigned to that category, or its name
// (or one of its category slugs) contains one of the folder's keywords.
function inFolder(product: Product, folder: Folder): boolean {
  if (folder.categoryId && product.categories?.some(c => c.id === folder.categoryId)) return true;
  if (folder.keywords.length === 0) return false;
  const haystack = [
    product.name,
    ...(product.categories || []).map(c => (c.slug || c.name).replace(/-/g, ' ')),
  ].join(' | ').toLowerCase();
  return folder.keywords.some(k => haystack.includes(k));
}

const isChargerProtector = (p: Product) => !!p.categories?.some(c => c.slug === 'charger-covers');

function getIphoneVersion(name: string): number {
  const match = name.match(/iphone\s*(\d+)/i);
  if (match && match[1]) return parseInt(match[1], 10);
  return 0;
}

// --- MAIN COMPONENT ---
export default function AppleCollectionPage() {
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState('');

  // FETCH DATA
  const { data: folderData } = useQuery({
    queryKey: ['device-folders', DEVICE_PARENT_SLUG],
    queryFn: fetchFolders,
    staleTime: 60_000,
  });
  const folders = folderData?.folders ?? FALLBACK_FOLDERS;
  const pageTitle = folderData?.title ?? 'Apple';
  const activeFolder = folders.find(f => f.key === activeCategory) || null;

  const { data: allProducts } = useQuery<Product[]>({
    queryKey: ['apple-products'],
    queryFn: async () => {
      const result = await fetchProducts();
      // Charger protectors mention "iPhone 18/20W" but aren't phone covers
      return ((result || []) as unknown as Product[]).filter((p) => !isChargerProtector(p));
    },
    staleTime: 60_000,
  });

  const products = useMemo(() => {
    if (!allProducts) return undefined;
    return allProducts.filter((p) =>
      p.name.toLowerCase().includes('iphone') ||
      p.categories?.some(c => c.name.toLowerCase().includes('apple')) ||
      folders.some(f => f.categoryId && p.categories?.some(c => c.id === f.categoryId))
    );
  }, [allProducts, folders]);

  const searchTerm = searchInput.trim().toLowerCase();

  // FILTER LOGIC
  const results = useMemo(() => {
    if (!products) return [];
    let filtered = activeFolder
      ? products.filter(p => inFolder(p, activeFolder))
      : products;
    if (searchTerm) filtered = filtered.filter(p => p.name.toLowerCase().includes(searchTerm));

    return [...filtered].sort((a, b) => {
      const verA = getIphoneVersion(a.name);
      const verB = getIphoneVersion(b.name);
      if (verA !== verB) return verB - verA; 
      return parseFloat(b.price || '0') - parseFloat(a.price || '0');
    });
  }, [products, activeFolder, searchTerm]);

  // HELPER: Get first image for category thumbnail
  const getSeriesImage = (folder: Folder) => {
    if (folder.image) return folder.image;
    if (!products) return null;
    const rep = products.find(p => inFolder(p, folder));
    return rep?.images?.[0]?.src || null;
  };


  // --- RENDER HELPERS ---
  const CategoryRow = ({ series }: { series: Folder }) => {
    const imageSrc = getSeriesImage(series);
    
    return (
      <div 
        onClick={() => setActiveCategory(series.key)}
        className="flex items-stretch gap-4 cursor-pointer group"
      >
        {/* Left Square (Image) */}
        <div className="w-24 h-24 flex-shrink-0 bg-white rounded-3xl p-2 flex items-center justify-center shadow-sm border border-gray-100 group-hover:border-black transition-colors">
          <div className="relative w-full h-full">
             {imageSrc ? (
               <Image 
                 src={imageSrc} 
                 alt={series.name}
                 fill
                 className="object-contain p-1 mix-blend-multiply"
               />
             ) : (
               <Smartphone className="w-8 h-8 text-gray-300 absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
             )}
          </div>
        </div>

        {/* Right Bar (Text) */}
        <div className="flex-1 bg-white rounded-3xl px-6 flex items-center justify-between shadow-sm border border-gray-100 group-hover:border-black transition-colors">
          <span className="text-lg font-medium text-gray-900">{series.name}</span>
          <ChevronRight className="w-5 h-5 text-gray-400 group-hover:text-black transition-colors" />
        </div>
      </div>
    );
  };

  return (
    <main className="min-h-screen bg-[#F5F5F7] text-gray-900 font-sans pb-20">
      
      {/* Top Search & Nav Area */}
      <div className="sticky top-0 z-30 bg-[#F5F5F7]/95 backdrop-blur-md pt-4 pb-2 px-4 space-y-4">
        
        {/* Search Bar (Rounded Pill) */}
        <div className="relative shadow-sm">
          <input 
            type="text" 
            placeholder="Search" 
            className="w-full bg-white h-12 rounded-full px-12 text-lg placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-black/5"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
          {searchInput && <X onClick={() => setSearchInput('')} className="absolute right-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400 cursor-pointer" />}
        </div>

        {/* Header Title when deeper in nav */}
        {activeCategory && (
           <div className="flex items-center gap-2 pt-2">
             <button onClick={() => setActiveCategory(null)} className="p-2 hover:bg-white rounded-full">
               <ArrowLeft className="w-6 h-6" />
             </button>
             <h1 className="text-2xl font-bold tracking-tight">
               {activeFolder?.name}
             </h1>
           </div>
        )}
      </div>

      <div className="max-w-2xl mx-auto px-4 mt-4">
        
        {/* VIEW 1: CATEGORY LIST (Reference Style) */}
        {!activeCategory && !searchTerm ? (
          <div className="space-y-4">
            <h2 className="text-xl font-bold px-1 mb-4">{pageTitle}</h2>
            <div className="flex flex-col gap-4">
              {folders.map((series) => (
                <CategoryRow key={series.key} series={series} />
              ))}
            </div>
          </div>
        ) : (
          
          /* VIEW 2: PRODUCT GRID */
          <div className="grid grid-cols-2 gap-4">
             {results.length === 0 ? (
               <div className="col-span-full py-20 text-center text-gray-500">
                 No products found in this series.
               </div>
             ) : (
               results.map((product) => (
                 <Link 
                   key={product.id}
                   href={`/product/${productToSlug(product)}`}
                   className="bg-white rounded-3xl p-4 flex flex-col items-center gap-3 shadow-sm border border-transparent hover:border-black transition-all"
                 >
                   <div className="relative w-full aspect-square bg-gray-50 rounded-2xl overflow-hidden">
                     {product.images?.[0] ? (
                       <Image
                         src={product.images[0].src}
                         alt={product.name}
                         fill
                         className="object-cover mix-blend-multiply"
                       />
                     ) : (
                       <Smartphone className="w-10 h-10 text-gray-300 absolute inset-0 m-auto" />
                     )}
                   </div>
                   
                   <div className="text-center w-full">
                     <h3 className="text-sm font-medium line-clamp-2 leading-tight min-h-[2.5em]">
                       {product.name}
                     </h3>
                     <p className="text-sm font-bold mt-2">
                       ₹{parseFloat(product.price || '0').toLocaleString()}
                     </p>
                   </div>
                 </Link>
               ))
             )}
          </div>
        )}
      </div>
    </main>
  );
}
