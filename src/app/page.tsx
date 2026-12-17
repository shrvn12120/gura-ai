import HomeTabs from "@/components/home-tabs";
import { Suspense } from "react";
import { getActiveNotices } from "./action";

const Chat = async () => {
  "use cache";

  const notices = await getActiveNotices();
  return <HomeTabs notices={notices} />;
};

const page = async () => {
  return (
    <Suspense fallback={<HomeTabs notices={[]} />}>
      <Chat />
    </Suspense>
  );
};

export default page;
