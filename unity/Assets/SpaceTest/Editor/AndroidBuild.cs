using System;
using System.IO;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;
namespace SpaceTest.Editor {
 public static class AndroidBuild {
  const string Folder="Assets/SpaceTest/Settings";const string ScenePath="Assets/SpaceTest/Settings/Boot.unity";
  [MenuItem("SpaceTest/Prepare project")]
  public static void Prepare(){
   if(!File.Exists("Assets/Resources/SpaceTest/generated/catalog.json"))throw new Exception("Missing original assets: run node --import tsx scripts/bake-unity.mjs in the repo root.");
   Directory.CreateDirectory(Folder);AssetDatabase.Refresh();
   var renderer=AssetDatabase.LoadAssetAtPath<UniversalRendererData>(Folder+"/Renderer.asset");if(!renderer){renderer=ScriptableObject.CreateInstance<UniversalRendererData>();AssetDatabase.CreateAsset(renderer,Folder+"/Renderer.asset");}
   var pipeline=AssetDatabase.LoadAssetAtPath<UniversalRenderPipelineAsset>(Folder+"/URP.asset");if(!pipeline){pipeline=ScriptableObject.CreateInstance<UniversalRenderPipelineAsset>();AssetDatabase.CreateAsset(pipeline,Folder+"/URP.asset");}
   var so=new SerializedObject(pipeline);var list=so.FindProperty("m_RendererDataList");list.arraySize=1;list.GetArrayElementAtIndex(0).objectReferenceValue=renderer;so.FindProperty("m_DefaultRendererIndex").intValue=0;so.ApplyModifiedPropertiesWithoutUndo();pipeline.supportsHDR=true;pipeline.renderScale=1;pipeline.msaaSampleCount=2;pipeline.shadowDistance=85;pipeline.shadowCascadeCount=2;GraphicsSettings.defaultRenderPipeline=pipeline;QualitySettings.renderPipeline=pipeline;EditorUtility.SetDirty(pipeline);
   PlayerSettings.productName="SpaceTest";PlayerSettings.companyName="TSAK1111";PlayerSettings.SetApplicationIdentifier(UnityEditor.Build.NamedBuildTarget.Android,"com.tsak1111.spacetest");PlayerSettings.defaultInterfaceOrientation=UIOrientation.LandscapeLeft;PlayerSettings.colorSpace=ColorSpace.Linear;PlayerSettings.Android.minSdkVersion=AndroidSdkVersions.AndroidApiLevel26;PlayerSettings.Android.targetArchitectures=AndroidArchitecture.ARM64;PlayerSettings.SetScriptingBackend(UnityEditor.Build.NamedBuildTarget.Android,ScriptingImplementation.IL2CPP);
   PlayerSettings.SetUseDefaultGraphicsAPIs(BuildTarget.Android,false);PlayerSettings.SetGraphicsAPIs(BuildTarget.Android,new[]{GraphicsDeviceType.OpenGLES3,GraphicsDeviceType.Vulkan});
   var shaders=new[]{Shader.Find("SpaceTest/ModelLit"),Shader.Find("SpaceTest/Terrain"),Shader.Find("SpaceTest/Sky"),Shader.Find("SpaceTest/Planet"),Shader.Find("SpaceTest/Water")};
   var graphics=new SerializedObject(AssetDatabase.LoadAllAssetsAtPath("ProjectSettings/GraphicsSettings.asset")[0]);var always=graphics.FindProperty("m_AlwaysIncludedShaders");if(always!=null){foreach(var shader in shaders){if(!shader)throw new Exception("Missing shader");bool present=false;for(int i=0;i<always.arraySize;i++)if(always.GetArrayElementAtIndex(i).objectReferenceValue==shader)present=true;if(!present){always.InsertArrayElementAtIndex(always.arraySize);always.GetArrayElementAtIndex(always.arraySize-1).objectReferenceValue=shader;}}graphics.ApplyModifiedPropertiesWithoutUndo();}
   var scene=EditorSceneManager.NewScene(NewSceneSetup.EmptyScene,NewSceneMode.Single);new GameObject("SpaceTest").AddComponent<GameShell>();EditorSceneManager.SaveScene(scene,ScenePath);EditorBuildSettings.scenes=new[]{new EditorBuildSettingsScene(ScenePath,true)};AssetDatabase.SaveAssets();
  }
  [MenuItem("SpaceTest/Build Android APK")]
  public static void Build(){Prepare();Directory.CreateDirectory("Build/Android");EditorUserBuildSettings.buildAppBundle=false;var report=BuildPipeline.BuildPlayer(new BuildPlayerOptions{scenes=new[]{ScenePath},locationPathName="Build/Android/SpaceTest.apk",target=BuildTarget.Android,options=BuildOptions.None});if(report.summary.result!=BuildResult.Succeeded)throw new Exception("APK build failed: "+report.summary.result);Debug.Log("Android APK: "+report.summary.totalSize+" bytes");}
 }
 public class NativeTextureImporter:AssetPostprocessor {
  void OnPreprocessTexture(){if(!assetPath.Contains("/SpaceTest/generated/textures/"))return;var t=(TextureImporter)assetImporter;t.sRGBTexture=!assetPath.Contains("__linear");t.mipmapEnabled=true;t.wrapMode=TextureWrapMode.Repeat;t.filterMode=FilterMode.Trilinear;t.anisoLevel=4;t.maxTextureSize=2048;t.textureCompression=TextureImporterCompression.CompressedHQ;}
 }
}
