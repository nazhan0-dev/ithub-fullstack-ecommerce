import HeroBento from "../components/home/HeroBento";
import CategoryBento from "../components/home/CategoryBento";
import ProductRunway from "../components/home/ProductRunway";
import BestSeller from "../components/home/BestSeller";
import NewProduct from "../components/home/NewProduct";

const Home = () => (
  <div className="space-y-10">
    <HeroBento />
    <CategoryBento />
    <ProductRunway />
    <BestSeller />
    <NewProduct />
  </div>
);

export default Home;
