import { Vector3 } from 'three';

export interface SkyObstacle { center: Vector3; radius: number }

function sightBlockers(origin: Vector3, target: Vector3, obstacles: readonly SkyObstacle[]): SkyObstacle[] {
  const line = target.clone().sub(origin);
  const distance = line.length();
  if (distance < 1e-6) return [];
  line.multiplyScalar(1 / distance);
  return obstacles.filter(obstacle => {
    const offset = obstacle.center.clone().sub(origin);
    const projection = offset.dot(line);
    const padding = Math.max(0, obstacle.radius) + 0.5;
    if (offset.lengthSq() < padding * padding) return true;
    if (projection <= 0 || projection >= distance) return false;
    return offset.lengthSq() - projection * projection < padding * padding;
  });
}

/** Find the smallest nearby non-occluded viewing point. The atlas may move the
 * observer a few body radii if a planet lies between the camera and its target. */
export function findPhenomenonVantage(origin: Vector3, target: Vector3, obstacles: readonly SkyObstacle[]): Vector3 {
  const blockers = sightBlockers(origin, target, obstacles);
  if (blockers.length === 0) return origin.clone();
  const forward = target.clone().sub(origin).normalize();
  const worldUp = Math.abs(forward.y) > 0.97 ? new Vector3(1,0,0) : new Vector3(0,1,0);
  const right = new Vector3().crossVectors(forward, worldUp).normalize();
  const up = new Vector3().crossVectors(right, forward).normalize();
  const maxRadius = Math.max(1,...blockers.map(sphere=>sphere.radius));
  const headings = [right, right.clone().negate(), up, up.clone().negate(),
    right.clone().add(up).normalize(), right.clone().sub(up).normalize(),
    up.clone().sub(right).normalize(), right.clone().add(up).normalize().negate()];
  for (const factor of [1.5, 2.5, 4, 8, 16]) {
    for (const heading of headings) {
      const candidate = origin.clone().addScaledVector(heading, maxRadius * factor);
      if (sightBlockers(candidate, target, obstacles).length === 0) return candidate;
    }
  }
  return origin.clone();
}
