// Giới hạn số lượt gọi trong một cửa sổ thời gian. Lượt vượt quá phải chờ, theo đúng thứ tự.
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const createRateLimiter = ({ limit, windowMs, now = () => Date.now(), sleep = wait }) => {
  const sentAt = []; // Thời điểm của các lượt gọi gần nhất
  let queue = Promise.resolve();

  const take = async () => {
    if (sentAt.length >= limit) {
      const delay = sentAt[0] + windowMs - now();
      if (delay > 0) await sleep(delay);
      sentAt.shift();
    }
    sentAt.push(now());
  };

  return () => {
    queue = queue.then(take);
    return queue;
  };
};
