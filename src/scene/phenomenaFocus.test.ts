import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {findPhenomenonVantage} from './phenomenaFocus';

test('deep-sky navigation leaves an unobstructed camera where it is',()=>{
  const origin=new Vector3(0,0,10);
  const result=findPhenomenonVantage(origin,new Vector3(0,0,1000),[{center:new Vector3(30,0,50),radius:5}]);
  assert.ok(result.equals(origin));
});

test('atlas shifts the camera outside an intervening planet while preserving proximity',()=>{
  const origin=new Vector3(0,0,10),target=new Vector3(0,0,-1000),planet=new Vector3();
  const result=findPhenomenonVantage(origin,target,[{center:planet,radius:6}]);
  assert.ok(result.distanceTo(origin)>6&&result.distanceTo(origin)<25);
  const d=target.clone().sub(result).normalize(),v=planet.clone().sub(result);
  assert.ok(v.lengthSq()-v.dot(d)**2>36);
});
