import React from 'react';
import { BrandWall } from '.';
import { usePageContent } from '../../content/siteContent';
import home from '../../content/pages/home.json';

// "Our brands" on the pages other than Home. Every page has its own heading and
// switch (`copy`); the logos are the one list of the home page.
export default function OurBrands({ copy, tone }) {
  const { items } = usePageContent('home', home).brands;
  return <BrandWall id="brands" tone={tone} {...copy} items={items} />;
}
