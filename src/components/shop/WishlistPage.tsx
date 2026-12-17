import React from 'react';
import { motion } from 'motion/react';
import { Heart } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { ProductCard } from '../common/ProductCard';

export const WishlistPage: React.FC = () => {
  const { wishlist, products, openCategoryPage } = useStore();

  const wishlistedProducts = products.filter((p) => wishlist.includes(p.id));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      {/* Header */}
      <div className="mb-8 border-b border-[#EBE4DD] pb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="typo-eyebrow text-[#7A1438]">
            Curated Vault
          </p>
          <h1 className="typo-h1 text-neutral-900 mt-1">
            My Wishlist ({wishlistedProducts.length})
          </h1>
        </div>
        {wishlistedProducts.length > 0 && (
          <button
            onClick={() => openCategoryPage('all', null)}
            className="vyora-gold-underline pb-0.5 typo-btn-sm text-[#5B112B] cursor-pointer"
          >
            Discover More Treasures
          </button>
        )}
      </div>

      {/* Grid or Empty State */}
      {wishlistedProducts.length === 0 ? (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="bg-white p-12 sm:p-16 rounded-2xl border border-[#EBE4DD] text-center space-y-4 max-w-md mx-auto shadow-2xs"
        >
          <div className="w-16 h-16 rounded-full bg-[#FAF2EB] text-[#7A1438] flex items-center justify-center mx-auto">
            <Heart className="w-8 h-8" />
          </div>
          <h2 className="typo-h3 text-neutral-900">Your wishlist is empty</h2>
          <p className="typo-caption text-neutral-500 leading-relaxed">
            Save your favorite handcrafted sarees, polki jewels, and home accents to review them anytime.
          </p>
          <button
            onClick={() => openCategoryPage('all', null)}
            className="vyora-btn-press py-2.5 px-6 typo-btn-sm text-white bg-[#5B112B] hover:bg-[#430C1F] rounded-full cursor-pointer"
          >
            Explore Masterpiece Catalog
          </button>
        </motion.div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {wishlistedProducts.map((prod, idx) => (
            <motion.div
              key={prod.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.32, delay: Math.min(idx % 4, 3) * 0.04, ease: [0.22, 1, 0.36, 1] }}
            >
              <ProductCard product={prod} />
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
};
